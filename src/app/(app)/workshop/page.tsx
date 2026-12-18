
"use client";

import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage, Complaint, Task, User, JobMovement, GeneratedDocumentRecord, Payment, PaymentStatus, RentalCharge, getClientDeliveryWaybills, getSignedCustomerWaybills, getEffectiveItemCustomerDeliveredQty, getEffectiveItemCompletedQty, resolveCompletedItemRemark } from "@/lib/types";
import { SignedWaybillUploadDialog } from "@/components/signed-waybill-upload-dialog";
import { combineUploadedFiles, inferDocumentMimeType, openLocalFileInNewTab } from "@/lib/pdf-merge-utils";
import { MultiDocumentPreviewModal, PreviewableDocItem } from "@/components/multi-document-preview-modal";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Paperclip, Link as LinkIcon, Loader2, FolderOpen, FileText, FileCheck, DollarSign, Edit, Edit2, MoreHorizontal, CheckCircle, UploadCloud, Upload, Check, X, Truck, ListChecks, RotateCcw, FileDown, FileSpreadsheet, MapPin, History, PlusCircle, Plus, Trash2, ChevronsUpDown, ChevronDown, Clock, RefreshCw, XCircle, Store, Calendar, Wrench, Percent, CheckSquare, Download, Printer, ClipboardCheck, CheckCircle2, Undo2, Search, Eye, AlertCircle, UserCheck } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { printHtmlElement } from '@/lib/print-utils';
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { SheetPasteModal, SheetItemResult } from "@/components/sheet-paste-modal";
import { Button } from "@/components/ui/button";
import { getPublicUrl, uploadFile, deleteItem } from "@/lib/firebase-storage";
import { useRouter, usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { doc, updateDoc, runTransaction, collection, query, where, getDocs, limit, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn, sanitizeFirestoreData } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { PrintableDocument } from "@/components/printable-document";
import { generateJobOrderNumber } from "@/lib/numbering";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { hasActionPermission } from "@/lib/permissions";
import { RentalPeriodRatePicker } from "@/components/rental-period-rate-picker";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const uid = () => `item_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_TASK: Partial<Task> = {
  description: "",
  assignedToIds: [],
  dueDate: new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().split('T')[0],
  status: "Pending",
};

export default function WorkFlowPage() {
    const { jobOrders, loggedInUser, requests, users, currency, workshopStages, workshopSettings, setJobOrders, complaints, updateComplaint, tasks, addTask, updateTask, businessProfile, customers, addCustomer, addJobOrder, paymentTypes, inventory, inventoryCategories, departments, workflowNotificationCount, taxes } = useSettings();
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    // Financial visibility check: regular workshop staff are blind to amounts/costs
    const canViewFinancials = useMemo(() => canUserViewFinancials(loggedInUser), [loggedInUser]);

    // Role-based operational action permissions
    const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
    const canAdvanceStages = useMemo(() => hasActionPermission(loggedInUser, 'ADVANCE_WORKSHOP_STAGES', userRole), [loggedInUser, userRole]);
    const canManageJobOrders = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_JOB_ORDERS', userRole), [loggedInUser, userRole]);
    const canManageTasks = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_TASKS', userRole), [loggedInUser, userRole]);

    // Workshop New Job Modal States
    const [isNewJobModalOpen, setIsNewJobModalOpen] = useState(false);
    const [workshopJobType, setWorkshopJobType] = useState<JobOrder['type']>('Order');
    const [isWorkshopPosOpen, setIsWorkshopPosOpen] = useState(false);
    const [workshopJobNumber, setWorkshopJobNumber] = useState("");
    const [workshopCustomerId, setWorkshopCustomerId] = useState("");
    const [workshopCustomerName, setWorkshopCustomerName] = useState("");
    const [workshopCustomerAddress, setWorkshopCustomerAddress] = useState("");
    const [isWorkshopMultiCustomer, setIsWorkshopMultiCustomer] = useState(false);
    const [workshopContactPerson, setWorkshopContactPerson] = useState("");
    const [workshopPoNumber, setWorkshopPoNumber] = useState("");
    const [workshopDescription, setWorkshopDescription] = useState("");
    const [workshopGeneralRemark, setWorkshopGeneralRemark] = useState("");
    const [workshopDate, setWorkshopDate] = useState(() => new Date().toISOString().split("T")[0]);
    const [workshopDeadline, setWorkshopDeadline] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d.toISOString().split("T")[0];
    });
    const [workshopItems, setWorkshopItems] = useState<JobOrderItem[]>([]);
    const workshopHasPartNumber = useMemo(() => {
        return Boolean(workshopItems?.some(it => it.partNumber && it.partNumber.trim() !== ''));
    }, [workshopItems]);
    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [expandedJobIds, setExpandedJobIds] = useState<Set<string>>(() => new Set());
    const toggleJobCollapse = (jobId: string) => {
        setExpandedJobIds(prev => {
            const next = new Set(prev);
            if (next.has(jobId)) next.delete(jobId);
            else next.add(jobId);
            return next;
        });
    };
    const toggleCollapseAll = () => {
        const targetList = filteredJobOrderDetails.length > 0 ? filteredJobOrderDetails : jobOrderDetails;
        const allExpanded = targetList.length > 0 && targetList.every(j => expandedJobIds.has(j.id));
        if (allExpanded) {
            setExpandedJobIds(new Set());
        } else {
            setExpandedJobIds(new Set(targetList.map(j => j.id)));
        }
    };
    const [newCustomerName, setNewCustomerName] = useState("");
    const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
    const [isSubmittingJob, setIsSubmittingJob] = useState(false);

    // Signed Customer Waybill Upload & Multi-File Preview States
    const [isSignedWaybillDialogOpen, setIsSignedWaybillDialogOpen] = useState(false);
    const [signedWaybillJob, setSignedWaybillJob] = useState<JobOrder | null>(null);
    const [signedWaybillTargetRec, setSignedWaybillTargetRec] = useState<GeneratedDocumentRecord | null>(null);
    const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
    const [previewFiles, setPreviewFiles] = useState<PreviewableDocItem[]>([]);
    const [previewFileIndex, setPreviewFileIndex] = useState(0);

    const handleOpenSignedWaybillUpload = (job: JobOrder, targetWaybill?: GeneratedDocumentRecord | null) => {
        setSignedWaybillJob(job);
        setSignedWaybillTargetRec(targetWaybill || null);
        setIsSignedWaybillDialogOpen(true);
    };

    const handlePreviewDocuments = async (docRefs: (DocumentReference | string)[], initialIndex = 0) => {
        if (!loggedInUser?.businessId || !docRefs || docRefs.length === 0) return;
        try {
            const resolved = await Promise.all(
                docRefs.map(async (docRef) => {
                    const pathStr = typeof docRef === 'string' ? docRef : docRef.path;
                    const nameStr = (typeof docRef === 'object' && docRef.name) || pathStr.split('/').pop() || 'Document';
                    let url = (typeof docRef === 'object' && docRef.url && docRef.url.startsWith('http')) ? docRef.url : (documentUrls[pathStr] || '');
                    if (!url && pathStr && loggedInUser?.businessId) {
                        url = await getPublicUrl(loggedInUser.businessId, pathStr);
                    }
                    const knownType = typeof docRef === 'object' ? ((docRef as any).type || (docRef as any).contentType) : undefined;
                    return {
                        url,
                        name: nameStr,
                        type: inferDocumentMimeType(nameStr || pathStr || url, knownType),
                    } as PreviewableDocItem;
                })
            );
            setPreviewFiles(resolved.filter((r) => Boolean(r.url)));
            setPreviewFileIndex(Math.max(0, Math.min(resolved.length - 1, initialIndex)));
            setIsDocPreviewOpen(true);
        } catch (err: any) {
            toast({ title: "Failed to Preview Document", description: err.message, variant: "destructive" });
        }
    };

    const handlePreviewSignedWaybill = async (docRef: DocumentReference | string) => {
        await handlePreviewDocuments([docRef], 0);
    };

    const handleDeleteSignedWaybillDocument = async (job: JobOrder, docRef: DocumentReference | string) => {
        if (!loggedInUser?.businessId) return;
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
            const updatedHistory = (job.generatedHistory || []).map(h =>
                h.signedWaybillDocument?.path === docPath ? { ...h, signedWaybillDocument: null } : h
            );
            const safeUpdate = sanitizeFirestoreData({
                signedWaybillDocuments: updatedSignedDocs,
                generatedHistory: updatedHistory,
            });
            await updateDoc(doc(db, 'job_orders', job.id), safeUpdate);
            const updatedJob: JobOrder = { ...job, signedWaybillDocuments: updatedSignedDocs, generatedHistory: updatedHistory };
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));
            setSignedWaybillJob(prev => prev && prev.id === job.id ? updatedJob : prev);
            toast({ title: "Signed Waybill Removed", description: "Signed waybill copy removed from this job order." });
        } catch (err: any) {
            toast({ title: "Error Removing Signed Waybill", description: err.message, variant: "destructive" });
        }
    };

    // Workshop Payment Tracking
    const [workshopPaymentStatus, setWorkshopPaymentStatus] = useState<PaymentStatus>("Unpaid");
    const [workshopPayments, setWorkshopPayments] = useState<Payment[]>([]);

    const handleAddWorkshopPayment = () => {
        const newPayment: Payment = {
            id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            amount: 0,
            date: new Date().toISOString(),
            method: paymentTypes?.[0]?.name || "Cash",
        };
        setWorkshopPayments(prev => [...prev, newPayment]);
    };

    const handleWorkshopPaymentChange = (id: string, field: 'amount' | 'date' | 'method', value: any) => {
        setWorkshopPayments(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
    };

    const handleRemoveWorkshopPayment = (id: string) => {
        setWorkshopPayments(prev => prev.filter(p => p.id !== id));
    };

    // Workshop Rental Period & Charges States
    const [workshopRentalDays, setWorkshopRentalDays] = useState<number>(1);
    const [workshopRentalStartDate, setWorkshopRentalStartDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
    const [workshopRentalEndDate, setWorkshopRentalEndDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
    const [workshopRentalRatePerDay, setWorkshopRentalRatePerDay] = useState<number>(0);
    const [workshopRentalCharges, setWorkshopRentalCharges] = useState<RentalCharge[]>([]);

    const calculateRentalDaysFromDates = (start?: string, end?: string): number => {
        if (!start || !end) return 1;
        const s = new Date(start);
        const e = new Date(end);
        if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
        const diffTime = e.getTime() - s.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        return Math.max(1, diffDays >= 0 ? diffDays + 1 : 1);
    };

    const handleAddWorkshopRentalCharge = () => {
        const newCharge: RentalCharge = {
            id: `chg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            name: '',
            amount: 0,
        };
        setWorkshopRentalCharges(prev => [...prev, newCharge]);
    };

    const handleWorkshopRentalChargeChange = (id: string, field: 'name' | 'amount', value: any) => {
        setWorkshopRentalCharges(prev => prev.map(ch => ch.id === id ? { ...ch, [field]: value } : ch));
    };

    const handleRemoveWorkshopRentalCharge = (id: string) => {
        setWorkshopRentalCharges(prev => prev.filter(ch => ch.id !== id));
    };

    const handleUpdateWorkshopItemPrice = (itemId: string, newPrice: number) => {
        setWorkshopItems(prev => prev.map(it => it.id === itemId ? { ...it, price: newPrice } : it));
    };

    const handleUpdateWorkshopItemRentalDays = (itemId: string, newDays: number) => {
        setWorkshopItems(prev => prev.map(it => it.id === itemId ? { ...it, rentalDays: newDays } : it));
    };

    // Workshop Rental Return Inspection States
    const [isReturnInspectionDialogOpen, setIsReturnInspectionDialogOpen] = useState(false);
    const [returnInspectionJob, setReturnInspectionJob] = useState<JobOrder | null>(null);
    const [returnInspectionItem, setReturnInspectionItem] = useState<JobOrderItem | null>(null);
    const [returnInspectionCondition, setReturnInspectionCondition] = useState<string>('Good (Ready for Stock / Re-Rent)');
    const [returnInspectionNotes, setReturnInspectionNotes] = useState<string>('');
    const [returnInspectionWaybillFile, setReturnInspectionWaybillFile] = useState<File | null>(null);
    const [isProcessingReturnInspection, setIsProcessingReturnInspection] = useState(false);
    const [returnInspectionProgress, setReturnInspectionProgress] = useState(0);

    // Workshop Document Uploads
    const [workshopDocuments, setWorkshopDocuments] = useState<DocumentReference[]>([]);
    const [isUploadingWorkshopDoc, setIsUploadingWorkshopDoc] = useState(false);
    const workshopFileInputRef = useRef<HTMLInputElement>(null);

    const handleWorkshopFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (!files || files.length === 0 || !loggedInUser?.businessId) return;

        setIsUploadingWorkshopDoc(true);
        const folder = `job_orders/${workshopJobNumber || 'drafts'}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({ path: `${folder}/${file.name}`, isPrivate: false });
            }
            setWorkshopDocuments(prev => [...prev, ...uploaded]);
            toast({ title: "Document(s) Attached", description: `${files.length} file(s) attached to this workshop job.` });
        } catch (err: any) {
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsUploadingWorkshopDoc(false);
            if (event.target) event.target.value = '';
        }
    };

    const handleRemoveWorkshopDocument = (index: number) => {
        setWorkshopDocuments(prev => prev.filter((_, i) => i !== index));
    };

    const handleOpenNewWorkshopJob = () => {
        if (!canManageJobOrders) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to create job orders.",
                variant: "destructive",
            });
            return;
        }
        const today = new Date().toISOString().split("T")[0];
        const nextNum = generateJobOrderNumber({
            businessName: businessProfile?.name,
            customerName: "",
            date: today,
            existingJobOrders: jobOrders,
        });
        setWorkshopJobType("Order");
        setWorkshopRentalDays(1);
        setWorkshopRentalStartDate(today);
        setWorkshopRentalEndDate(today);
        setWorkshopRentalRatePerDay(0);
        setWorkshopRentalCharges([]);
        setWorkshopJobNumber(nextNum);
        setWorkshopCustomerId("");
        setWorkshopCustomerName("");
        setWorkshopCustomerAddress("");
        setWorkshopContactPerson("");
        setWorkshopPoNumber("");
        setWorkshopDescription("");
        setWorkshopGeneralRemark("");
        setWorkshopDate(today);
        const d = new Date();
        d.setDate(d.getDate() + 7);
        setWorkshopDeadline(d.toISOString().split("T")[0]);
        setWorkshopItems([]);
        setIsWorkshopDirectAmount(false);
        setWorkshopFinalCost(0);
        setWorkshopDiscount(undefined);
        setWorkshopDiscountPercentage(undefined);
        setWorkshopVat(undefined);
        setWorkshopVatPercentage(undefined);
        setWorkshopPaymentStatus("Unpaid");
        setWorkshopPayments([]);
        setWorkshopDocuments([]);
        setIsWorkshopMultiCustomer(false);
        setIsNewJobModalOpen(true);
    };

    const handleSelectWorkshopCustomer = (customerId: string) => {
        const customer = customers.find(c => c.id === customerId);
        if (!customer) return;

        if (isWorkshopMultiCustomer) {
            const currentIds = (workshopCustomerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
            const currentNames = (workshopCustomerName?.split(',') || []).map(s => s.trim()).filter(Boolean);

            const isAlreadySelected = currentIds.includes(customer.id) || currentNames.some(n => n.toLowerCase() === customer.name.toLowerCase());

            const newIds = isAlreadySelected
                ? currentIds.filter(id => id !== customer.id)
                : [...currentIds, customer.id];

            const newNames = isAlreadySelected
                ? currentNames.filter(name => name.toLowerCase() !== customer.name.toLowerCase())
                : [...currentNames, customer.name];

            const updatedCustomerName = newNames.join(', ');
            setWorkshopCustomerId(newIds.join(','));
            setWorkshopCustomerName(updatedCustomerName);
            if (!isAlreadySelected && !workshopCustomerAddress && customer.address) {
                setWorkshopCustomerAddress(customer.address);
            }
            if (updatedCustomerName) {
                const nextNum = generateJobOrderNumber({
                    businessName: businessProfile?.name,
                    customerName: updatedCustomerName,
                    customerCode: customer.companyCode || null,
                    date: workshopDate,
                    existingJobOrders: jobOrders,
                });
                setWorkshopJobNumber(nextNum);
            }
        } else {
            setWorkshopCustomerId(customer.id);
            setWorkshopCustomerName(customer.name);
            setWorkshopCustomerAddress(customer.address || "");
            if (customer.contactPerson) {
                setWorkshopContactPerson(customer.contactPerson);
            }
            const nextNum = generateJobOrderNumber({
                businessName: businessProfile?.name,
                customerName: customer.name,
                customerCode: customer.companyCode || null,
                date: workshopDate,
                existingJobOrders: jobOrders,
            });
            setWorkshopJobNumber(nextNum);
            setCustomerPopoverOpen(false);
        }
    };

    const handleRemoveWorkshopCustomerByName = (nameToRemove: string) => {
        const currentNames = (workshopCustomerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
        const remainingNames = currentNames.filter(n => n.toLowerCase() !== nameToRemove.toLowerCase());

        const matchedCustomer = customers.find(c => c.name.toLowerCase() === nameToRemove.toLowerCase());
        const currentIds = (workshopCustomerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
        const remainingIds = matchedCustomer ? currentIds.filter(id => id !== matchedCustomer.id) : currentIds;

        setWorkshopCustomerId(remainingIds.join(','));
        setWorkshopCustomerName(remainingNames.join(', '));
    };

    const [isWorkshopDirectAmount, setIsWorkshopDirectAmount] = useState(false);
    const [workshopFinalCost, setWorkshopFinalCost] = useState<number>(0);
    const [workshopDiscount, setWorkshopDiscount] = useState<number | undefined>(undefined);
    const [workshopDiscountPercentage, setWorkshopDiscountPercentage] = useState<number | undefined>(undefined);
    const [workshopVat, setWorkshopVat] = useState<number | undefined>(undefined);
    const [workshopVatPercentage, setWorkshopVatPercentage] = useState<number | undefined>(undefined);

    const getWorkshopGrossSubtotal = (): number => {
        if (isWorkshopDirectAmount) {
            if (workshopItems.length === 1 && workshopItems[0]?.price && workshopItems[0].price > 0) {
                return workshopItems[0].price;
            }
            return (workshopFinalCost || 0) + (workshopDiscount || 0) - (workshopVat || 0);
        }
        const isRental = workshopJobType === 'Rental';
        const defaultDays = (workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : 1;
        const equipmentTotal = isRental
            ? (workshopItems || []).reduce((acc, it) => {
                const itemDays = (it.rentalDays && it.rentalDays > 0) ? it.rentalDays : defaultDays;
                return acc + (it.price || 0) * (it.quantity || 1) * itemDays;
              }, 0)
            : (workshopItems || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
        const rentalChargesTotal = isRental ? (workshopRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0) : 0;
        return equipmentTotal + rentalChargesTotal;
    };

    const handleWorkshopDiscountPercentageChange = (pctValue: string) => {
        if (pctValue === '') {
            setWorkshopDiscountPercentage(undefined);
            return;
        }
        const pct = parseFloat(pctValue);
        const subtotal = getWorkshopGrossSubtotal();
        const amt = (!isNaN(pct) && subtotal > 0)
            ? Math.round(((subtotal * pct) / 100) * 100) / 100
            : undefined;
        setWorkshopDiscountPercentage(!isNaN(pct) ? pct : undefined);
        setWorkshopDiscount(amt);
        const netAfterDisc = Math.max(0, subtotal - (amt || 0));
        let vatAmt = workshopVat || 0;
        if (workshopVatPercentage !== undefined && workshopVatPercentage > 0) {
            vatAmt = Math.round(((netAfterDisc * workshopVatPercentage) / 100) * 100) / 100;
            setWorkshopVat(vatAmt);
        }
        if (isWorkshopDirectAmount) {
            setWorkshopFinalCost(Math.round((netAfterDisc + vatAmt) * 100) / 100);
        }
    };

    const handleWorkshopDiscountAmountChange = (amtValue: string) => {
        if (amtValue === '') {
            setWorkshopDiscount(undefined);
            setWorkshopDiscountPercentage(undefined);
            const subtotal = getWorkshopGrossSubtotal();
            let vatAmt = workshopVat || 0;
            if (workshopVatPercentage !== undefined && workshopVatPercentage > 0) {
                vatAmt = Math.round(((subtotal * workshopVatPercentage) / 100) * 100) / 100;
                setWorkshopVat(vatAmt);
            }
            if (isWorkshopDirectAmount) {
                setWorkshopFinalCost(Math.round((subtotal + vatAmt) * 100) / 100);
            }
            return;
        }

        const amt = parseFloat(amtValue);
        const subtotal = getWorkshopGrossSubtotal();
        const accuratePct = (!isNaN(amt) && subtotal > 0)
            ? parseFloat(((amt / subtotal) * 100).toFixed(2))
            : undefined;
        setWorkshopDiscount(!isNaN(amt) ? amt : undefined);
        setWorkshopDiscountPercentage(accuratePct);
        const netAfterDisc = Math.max(0, subtotal - (amt || 0));
        let vatAmt = workshopVat || 0;
        if (workshopVatPercentage !== undefined && workshopVatPercentage > 0) {
            vatAmt = Math.round(((netAfterDisc * workshopVatPercentage) / 100) * 100) / 100;
            setWorkshopVat(vatAmt);
        }
        if (isWorkshopDirectAmount) {
            setWorkshopFinalCost(Math.round((netAfterDisc + vatAmt) * 100) / 100);
        }
    };

    const handleRemoveWorkshopDiscountPercentage = () => {
        setWorkshopDiscountPercentage(undefined);
    };

    const handleWorkshopVatPercentageChange = (pctValue: string) => {
        const pct = pctValue === '' ? undefined : parseFloat(pctValue);
        const subtotal = getWorkshopGrossSubtotal();
        const discountAmt = workshopDiscount || (workshopDiscountPercentage ? (subtotal * workshopDiscountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);
        const amt = (pct !== undefined && !isNaN(pct) && netAfterDisc > 0)
            ? Math.round(((netAfterDisc * pct) / 100) * 100) / 100
            : undefined;
        setWorkshopVatPercentage(pct !== undefined && !isNaN(pct) ? pct : undefined);
        setWorkshopVat(amt);
        if (isWorkshopDirectAmount) {
            setWorkshopFinalCost(Math.round((netAfterDisc + (amt || 0)) * 100) / 100);
        }
    };

    const handleWorkshopVatAmountChange = (amtValue: string) => {
        const amt = amtValue === '' ? undefined : parseFloat(amtValue);
        const subtotal = getWorkshopGrossSubtotal();
        const discountAmt = workshopDiscount || (workshopDiscountPercentage ? (subtotal * workshopDiscountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);
        const pct = (amt !== undefined && !isNaN(amt) && netAfterDisc > 0)
            ? Math.round(((amt / netAfterDisc) * 100) * 100) / 100
            : undefined;
        setWorkshopVat(amt !== undefined && !isNaN(amt) ? amt : undefined);
        setWorkshopVatPercentage(pct);
        if (isWorkshopDirectAmount) {
            setWorkshopFinalCost(Math.round((netAfterDisc + (amt || 0)) * 100) / 100);
        }
    };

    const [isWorkshopItemDialogOpen, setIsWorkshopItemDialogOpen] = useState(false);
    const [isWorkshopSheetModalOpen, setIsWorkshopSheetModalOpen] = useState(false);
    const [editingWorkshopItem, setEditingWorkshopItem] = useState<JobOrderItem | null>(null);
    const [isWorkshopManualItem, setIsWorkshopManualItem] = useState(true);
    const [workshopInventoryPopoverOpen, setWorkshopInventoryPopoverOpen] = useState(false);
    const [workshopInventorySearch, setWorkshopInventorySearch] = useState("");

    const handleOpenWorkshopItemDialog = (item: JobOrderItem | null) => {
        const serialNumber = ((workshopItems?.length || 0) + 1).toString();
        const defaultDays = (workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : undefined;
        const newItem: JobOrderItem = item ? { ...item, rentalDays: (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays } : {
            id: uid(),
            serialNumber,
            description: "",
            quantity: 1,
            remark: workshopJobType === 'Rental' ? "For Rent" : "In Fabrication / Workshop",
            price: 0,
            rentalDays: workshopJobType === 'Rental' ? defaultDays : undefined,
        };
        setEditingWorkshopItem(newItem);
        setIsWorkshopManualItem(!newItem.inventoryItemId);
        setIsWorkshopItemDialogOpen(true);
    };

    const handleSaveWorkshopItem = () => {
        if (!editingWorkshopItem) return;
        if (!editingWorkshopItem.description.trim()) {
            toast({ title: "Equipment Description Required", description: "Please provide a description for the item.", variant: "destructive" });
            return;
        }

        const itemToSave = {
            ...editingWorkshopItem,
            price: Number(editingWorkshopItem.price) || 0,
        };

        let newItems = [...workshopItems];
        const existingIndex = newItems.findIndex(i => i.id === itemToSave.id);
        if (existingIndex > -1) {
            newItems[existingIndex] = itemToSave;
        } else {
            newItems.push(itemToSave);
        }
        setWorkshopItems(prev => [...(prev || []), ...newItems]);
        toast({ title: `Item ${existingIndex > -1 ? 'Updated' : 'Added'}` });
        setIsWorkshopItemDialogOpen(false);
        setEditingWorkshopItem(null);
    };

    const handleDeleteWorkshopItem = (itemId: string) => {
        setWorkshopItems(prev => prev.filter(i => i.id !== itemId));
        toast({ title: "Item Removed", variant: "destructive" });
    };

    const handleSaveWorkshopSheetItems = (sheetItems: SheetItemResult[]) => {
        const defaultDays = (workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : undefined;
        const newItems: JobOrderItem[] = sheetItems.map((si, idx) => ({
            id: uid(),
            serialNumber: si.sn || String(idx + 1),
            description: si.description,
            quantity: si.quantity || 1,
            remark: workshopJobType === 'Rental' ? "For Rent" : "In Fabrication / Workshop",
            price: si.unitPrice || 0,
            rentalDays: workshopJobType === 'Rental' ? defaultDays : undefined,
        }));

        setWorkshopItems(newItems);
        setIsWorkshopSheetModalOpen(false);

        toast({
            title: "Sheet Items Applied!",
            description: `Loaded ${newItems.length} line item(s) into workshop job.`,
        });
    };

    const handleAddWorkshopItem = () => {
        handleOpenWorkshopItemDialog(null);
    };

    const handleConfirmWorkshopPosPicks = (picks: SelectedInventoryPick[]) => {
        const existing = workshopItems || [];
        const baseIndex = existing.length;
        const isRental = workshopJobType === 'Rental';

        const newItems: JobOrderItem[] = picks.map((p, idx) => ({
            id: uid(),
            serialNumber: String(baseIndex + idx + 1),
            description: p.name,
            quantity: p.quantity,
            // For Rental orders: inventory selling price is not rental rate. Default to Rate / Day if set, else 0!
            price: isRental ? (workshopRentalRatePerDay || 0) : (Number(p.price) || 0),
            rentalDays: isRental ? workshopRentalDays : undefined,
            remark: isRental ? 'For Rent' : 'In Fabrication / Workshop',
            inventoryItemId: p.inventoryItemId || null,
        }));

        setWorkshopItems([...existing, ...newItems]);
        setIsWorkshopPosOpen(false);
        toast({
            title: isRental ? "Rental Items Added" : "Items Added",
            description: isRental 
                ? `Added ${newItems.length} item(s). Please enter the Rate / Day for each rental item.`
                : `Added ${newItems.length} item(s) from inventory catalog.`,
        });
    };

    const handleUpdateWorkshopItem = (id: string, field: keyof JobOrderItem, value: any) => {
        setWorkshopItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
    };

    const handleRemoveWorkshopItem = (id: string) => {
        handleDeleteWorkshopItem(id);
    };

    const handleSaveWorkshopJob = async () => {
        if (!workshopCustomerName.trim()) {
            toast({ title: "Customer Name Required", description: "Please select or type a customer name.", variant: "destructive" });
            return;
        }
        if (!workshopDescription.trim() && workshopItems.every(i => !i.description.trim())) {
            toast({ title: "Job Description Required", description: "Please provide a job description or item details.", variant: "destructive" });
            return;
        }

        setIsSubmittingJob(true);
        try {
            let targetCustId = workshopCustomerId;
            if (!targetCustId) {
                const match = customers.find(c => c.name.toLowerCase() === workshopCustomerName.trim().toLowerCase());
                if (match) {
                    targetCustId = match.id;
                } else {
                    const newCustRef = await addDoc(collection(db, "customers"), {
                        name: workshopCustomerName.trim(),
                        address: workshopCustomerAddress.trim() || "",
                        businessId: loggedInUser?.businessId || "",
                        created_at: new Date().toISOString(),
                    });
                    targetCustId = newCustRef.id;
                }
            }

            const isRental = workshopJobType === 'Rental';

            const cleanItems = workshopItems
                .filter(i => i.description.trim())
                .map((i, idx) => ({
                    id: i.id || uid(),
                    serialNumber: i.serialNumber || String(idx + 1),
                    description: i.description.trim(),
                    quantity: Number(i.quantity) || 1,
                    remark: i.remark || (isRental ? "For Rent" : "In Fabrication / Workshop"),
                    price: Number(i.price) || 0,
                    rentalDays: isRental ? (i.rentalDays || workshopRentalDays || 1) : undefined,
                    inventoryItemId: i.inventoryItemId || null,
                }));

            const finalItems = cleanItems.length > 0 ? cleanItems : [{
                id: uid(),
                serialNumber: "1",
                description: workshopDescription.trim() || (isRental ? "Equipment Rental" : "Workshop Fabrication Service"),
                quantity: 1,
                remark: isRental ? "For Rent" : "In Fabrication / Workshop",
                price: isRental ? (workshopRentalRatePerDay || 0) : 0,
                rentalDays: isRental ? (workshopRentalDays || 1) : undefined,
            }];

            let finalJobNumber = workshopJobNumber;
            if (!finalJobNumber || finalJobNumber.includes("-CUST-")) {
                finalJobNumber = generateJobOrderNumber({
                    businessName: businessProfile?.name,
                    customerName: workshopCustomerName,
                    date: workshopDate,
                    existingJobOrders: jobOrders,
                });
            }

            const orderRentalDays = (workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : undefined;
            const defaultDays = orderRentalDays || 1;

            const calculatedEquipmentTotal = isRental
                ? finalItems.reduce((acc, it) => {
                    const itemDays = (it.rentalDays && it.rentalDays > 0) ? it.rentalDays : defaultDays;
                    return acc + (it.price || 0) * (it.quantity || 1) * itemDays;
                  }, 0)
                : finalItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

            const rentalChargesTotal = isRental
                ? (workshopRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
                : 0;

            const calculatedTotal = calculatedEquipmentTotal + rentalChargesTotal;
            const discountAmt = workshopDiscount || (workshopDiscountPercentage ? (calculatedTotal * workshopDiscountPercentage) / 100 : 0);
            const netAfterDiscount = Math.max(0, calculatedTotal - discountAmt);
            const vatAmt = workshopVat || (workshopVatPercentage ? (netAfterDiscount * workshopVatPercentage) / 100 : 0);
            const calculatedFinalCost = Math.round((netAfterDiscount + vatAmt) * 100) / 100;

            if (canViewFinancials && isWorkshopDirectAmount) {
                const gross = finalItems[0]?.price || calculatedTotal || (calculatedFinalCost + discountAmt - vatAmt);
                finalItems[0].price = gross;
            }

            const sanitizedItems = finalItems.map(it => {
                const clean: Record<string, any> = { ...it };
                clean.rentalDays = isRental ? (it.rentalDays || orderRentalDays || null) : null;
                for (const [k, v] of Object.entries(clean)) {
                    if (v === undefined) clean[k] = null;
                }
                return clean as JobOrderItem;
            });

            const rawJobOrderData: Record<string, any> = {
                jobOrderNumber: finalJobNumber,
                customerId: targetCustId,
                customerName: workshopCustomerName.trim(),
                customerAddress: workshopCustomerAddress.trim() || null,
                contactPerson: workshopContactPerson.trim() || '',
                poNumber: workshopPoNumber.trim() || '',
                description: workshopDescription.trim() || `Workshop Job for ${workshopCustomerName.trim()}`,
                generalRemark: workshopGeneralRemark.trim() || "Initiated directly at workshop.",
                date: new Date(workshopDate).toISOString(),
                deadline: new Date(workshopDeadline).toISOString(),
                type: workshopJobType,
                rentalDays: isRental ? (orderRentalDays || null) : null,
                rentalStartDate: isRental && workshopRentalStartDate ? new Date(workshopRentalStartDate).toISOString() : null,
                rentalEndDate: isRental && workshopRentalEndDate ? new Date(workshopRentalEndDate).toISOString() : null,
                rentalRatePerDay: isRental ? (workshopRentalRatePerDay || 0) : null,
                rentalCharges: isRental ? workshopRentalCharges : [],
                status: "In Progress", // Automatically pushed to workshop workflow!
                paymentStatus: workshopPaymentStatus,
                payments: workshopPayments,
                items: sanitizedItems,
                finalCost: calculatedFinalCost,
                discount: workshopDiscount !== undefined ? workshopDiscount : null,
                discountPercentage: workshopDiscountPercentage !== undefined ? workshopDiscountPercentage : null,
                vat: workshopVat !== undefined ? workshopVat : null,
                vatPercentage: workshopVatPercentage !== undefined ? workshopVatPercentage : null,
                requestDocuments: workshopDocuments,
                isDeskItem: true,
                deskOrigin: "WORKSHOP",
            };

            const jobOrderData: Record<string, any> = {};
            for (const [k, v] of Object.entries(rawJobOrderData)) {
                jobOrderData[k] = v === undefined ? null : v;
            }

            await addJobOrder(jobOrderData as unknown as Omit<JobOrder, "id" | "businessId">);

            toast({
                title: "Job Order Created in Workshop!",
                description: `Job #${finalJobNumber} for ${workshopCustomerName} has been added directly to WorkFlow in progress.`,
            });

            setIsNewJobModalOpen(false);
        } catch (error: any) {
            console.error("Error creating workshop job:", error);
            toast({
                title: "Failed to Create Job",
                description: error.message || "An unexpected error occurred.",
                variant: "destructive",
            });
        } finally {
            setIsSubmittingJob(false);
        }
    };

    const handleSaveNewCustomer = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!newCustomerName.trim() || !loggedInUser?.businessId) return;
        try {
            const newCustRef = await addDoc(collection(db, "customers"), {
                name: newCustomerName.trim(),
                businessId: loggedInUser.businessId,
                created_at: new Date().toISOString(),
            });
            setWorkshopCustomerId(newCustRef.id);
            setWorkshopCustomerName(newCustomerName.trim());
            setIsNewCustomerDialogOpen(false);
            setCustomerPopoverOpen(false);
            setNewCustomerName("");
            toast({ title: "Customer Created", description: `"${newCustomerName}" added.` });
        } catch (err: any) {
            toast({ title: "Error Creating Customer", description: err.message, variant: "destructive" });
        }
    };

    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<(Request & { requesterName?: string; usedCost?: number }) | null>(null);

    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [selectedJobForUpload, setSelectedJobForUpload] = useState<JobOrder | null>(null);
    
    const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<Partial<Task> | null>(null);
    const [selectedJobForTask, setSelectedJobForTask] = useState<JobOrder | null>(null);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
    const [dueTime, setDueTime] = useState("17:00");

    // Waybill and Tracking States
    const [isWaybillDialogOpen, setIsWaybillDialogOpen] = useState(false);
    const [waybillJobOrder, setWaybillJobOrder] = useState<JobOrder | null>(null);
    const [selectedWaybillItems, setSelectedWaybillItems] = useState<Record<string, boolean>>({});
    const [waybillItemQuantities, setWaybillItemQuantities] = useState<Record<string, number>>({});
    const [waybillRecipientType, setWaybillRecipientType] = useState<'Customer' | 'Partner'>('Customer');
    const [waybillPartnerName, setWaybillPartnerName] = useState('');
    const [waybillPartnerAddress, setWaybillPartnerAddress] = useState('');
    const [waybillRemark, setWaybillRemark] = useState('');

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [documentToPrint, setDocumentToPrint] = useState<{ jobOrder: JobOrder; type: 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice'; items: JobOrderItem[]; recipientType?: 'Customer' | 'Partner'; recipientName?: string; recipientAddress?: string; remark?: string; generatedDate?: string } | null>(null);
    const [activeHistoryRecord, setActiveHistoryRecord] = useState<GeneratedDocumentRecord | null>(null);
    const [sessionHistoryId, setSessionHistoryId] = useState<string | null>(null);
    const [isSavingHistory, setIsSavingHistory] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);
    const [workshopSearchQuery, setWorkshopSearchQuery] = useState("");



    const inProgressJobs = useMemo(() => {
        return jobOrders
            .filter(jo => {
                if (jo.status === 'In Progress') {
                    // Exclude non-rental jobs whose items have already been 100% delivered to the customer
                    if (jo.type !== 'Rental') {
                        const items = jo.items || [];
                        if (items.length > 0 && items.every(i => getEffectiveItemCustomerDeliveredQty(jo, i) >= Math.max(1, i.quantity || 1))) {
                            return false;
                        }
                    }
                    return true;
                }
                if (jo.type === 'Rental') {
                    const items = jo.items || [];
                    const hasPendingReturnInspection = items.some(i => i.returnPendingInspection);
                    const hasDispatchedNotReturned = items.some(i => !i.returned && getEffectiveItemCustomerDeliveredQty(jo, i) > 0);
                    if (hasPendingReturnInspection || (jo.status === 'Rented Out' && hasDispatchedNotReturned)) {
                        return true;
                    }
                }
                return false;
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
    }, [jobOrders]);
    
    const sortedWorkshopStages = useMemo(() => {
        return [...workshopStages].sort((a, b) => a.order - b.order);
    }, [workshopStages]);


    const jobOrderDetails = useMemo(() => {
        const usersById = new Map<string, User>();
        (users || []).forEach(u => {
            if (u.id) usersById.set(u.id, u);
        });

        const inventoryById = new Map<string, InventoryItem>();
        const inventoryByName = new Map<string, InventoryItem>();
        (inventory || []).forEach(inv => {
            if (inv.id) inventoryById.set(inv.id, inv);
            if (inv.name) inventoryByName.set(inv.name.trim().toLowerCase(), inv);
        });

        const complaintsByJobId = new Map<string, Complaint[]>();
        (complaints || []).forEach(c => {
            if (!c.jobOrderId) return;
            const arr = complaintsByJobId.get(c.jobOrderId) || [];
            arr.push(c);
            complaintsByJobId.set(c.jobOrderId, arr);
        });

        const tasksByJobId = new Map<string, Task[]>();
        (tasks || []).forEach(t => {
            if (!t.jobOrderId) return;
            const arr = tasksByJobId.get(t.jobOrderId) || [];
            arr.push(t);
            tasksByJobId.set(t.jobOrderId, arr);
        });

        return inProgressJobs.map(job => {
            const normJobId = job.id?.trim().toLowerCase();
            const normJobNumber = job.jobOrderNumber?.trim().toLowerCase();
            const normJobNumberWithoutHash = normJobNumber?.replace(/^#/, '');

            const jobRequests = requests.filter(r => {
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
                    if (unitPrice <= 0 && (inventoryById.size > 0 || inventoryByName.size > 0)) {
                        const matchedInv = (item.inventoryItemId ? inventoryById.get(item.inventoryItemId) : undefined)
                            || (item.name ? inventoryByName.get(item.name.trim().toLowerCase()) : undefined);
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
                    requesterName: (req.requestedById ? usersById.get(req.requestedById)?.name : undefined) || 'N/A',
                    usedCost: finalUsedCost,
                };
            });
            
            const normalizeDoc = (doc: string | DocumentReference): DocumentReference => 
                typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;

            const jobDocuments = (job.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: 'Direct', jobOrderId: job.id }));
            
            const requestDocuments = jobRequests.flatMap(req => 
                (req.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: `Request #${req.id.substring(0,5)}...`, jobOrderId: job.id }))
            );

            const allDocuments = [...jobDocuments, ...requestDocuments].filter(doc => !doc.isPrivate);
            
            const jobComplaints = [...(complaintsByJobId.get(job.id) || [])]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            const jobTasks = (tasksByJobId.get(job.id) || []).map(t => ({
                ...t,
                createdByInfo: t.createdBy ? usersById.get(t.createdBy) : undefined,
                assigneesInfo: (t.assignedToIds || []).map(id => usersById.get(id)).filter(Boolean) as User[],
            })).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

            return {
                ...job,
                requests: jobRequests,
                documents: allDocuments,
                complaints: jobComplaints,
                tasks: jobTasks,
            };
        });
    }, [inProgressJobs, requests, users, complaints, tasks, inventory]);

    const filteredJobOrderDetails = useMemo(() => {
        const q = workshopSearchQuery.trim().toLowerCase();
        if (!q) return jobOrderDetails;
        return jobOrderDetails.filter(job => {
            const topFields = [
                job.jobOrderNumber,
                `#${job.jobOrderNumber}`,
                job.customerName,
                job.contactPerson,
                job.poNumber,
                ...(job.poNumbers || []).map(p => p.poNumber),
                job.type === 'Rental' ? 'rental order' : 'non-rental order',
                job.status,
                job.description,
                job.generalRemark,
            ];
            if (topFields.some(val => val && String(val).toLowerCase().includes(q))) {
                return true;
            }
            if ((job.items || []).some(it =>
                [it.description, it.serialNumber, it.partNumber, it.remark, it.returnCondition, it.returnInspectionNotes]
                    .some(val => val && String(val).toLowerCase().includes(q))
            )) {
                return true;
            }
            if ((job.movements || []).some(mv =>
                [mv.recipientName, mv.recipientAddress, mv.details, ...(mv.items || [])]
                    .some(val => val && String(val).toLowerCase().includes(q))
            )) {
                return true;
            }
            if ((job.tasks || []).some(t => t.description?.toLowerCase().includes(q))) {
                return true;
            }
            if ((job.complaints || []).some(c => c.subject?.toLowerCase().includes(q) || c.complaint?.toLowerCase().includes(q))) {
                return true;
            }
            if ((job.requests || []).some(r =>
                r.description?.toLowerCase().includes(q) ||
                r.requesterName?.toLowerCase().includes(q) ||
                (r.items || []).some(ri => ri.name?.toLowerCase().includes(q))
            )) {
                return true;
            }
            return false;
        });
    }, [jobOrderDetails, workshopSearchQuery]);
    
    // Only resolve public attachment URLs for currently expanded jobs (never block initial /workshop mount)
    const allPublicDocuments = useMemo(() => {
        const isSearchActive = workshopSearchQuery.trim().length > 0;
        return filteredJobOrderDetails
            .filter(jod => isSearchActive || expandedJobIds.has(jod.id))
            .flatMap(jod => jod.documents);
    }, [filteredJobOrderDetails, expandedJobIds, workshopSearchQuery]);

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
    
    const handleOpenRequestDetails = (request: (Request & { requesterName?: string; usedCost?: number })) => {
        setSelectedRequest(request);
        setRequestDetailsOpen(true);
    };

    const handleStageToggle = async (jobId: string, itemId: string, stageId: string, isChecked: boolean) => {
        if (!canAdvanceStages) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to advance workshop production stages.",
                variant: "destructive",
            });
            return;
        }
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;
        const item = job.items.find(i => i.id === itemId);
        if (!item) return;

        const currentCompleted = item.completedStages || [];
        const newCompletedStages = isChecked
            ? [...currentCompleted, stageId]
            : currentCompleted.filter(id => id !== stageId);
            
        const updatedItems = job.items.map(i => 
            i.id === itemId ? { ...i, completedStages: newCompletedStages } : i
        );

        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, {
            items: updatedItems,
        });
        
        setJobOrders(prev => prev.map(j => j.id === jobId ? {...j, items: updatedItems} : j));
    };

    const handleSetCompletedStages = async (jobId: string, itemId: string, stageIds: string[]) => {
        if (!canAdvanceStages) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to advance workshop production stages.",
                variant: "destructive",
            });
            return;
        }
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;
        const item = job.items.find(i => i.id === itemId);
        if (!item) return;

        const uniqueStages = Array.from(new Set(stageIds));
        const updatedItems = job.items.map(i =>
            i.id === itemId ? { ...i, completedStages: uniqueStages } : i
        );

        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, {
            items: updatedItems,
        });

        setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, items: updatedItems } : j));
    };

    const handleUpdateCompletedQuantity = async (jobId: string, itemId: string, targetCompletedQty: number) => {
        if (!canAdvanceStages) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to update workshop item completion.",
                variant: "destructive",
            });
            return;
        }
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;

        const updatedItems = (job.items || []).map(i => {
            if (i.id === itemId) {
                const deliveredFloor = getEffectiveItemCustomerDeliveredQty(job, i);
                const newQty = Math.max(deliveredFloor, Math.min(i.quantity, targetCompletedQty));
                const isItemDone = newQty >= i.quantity;
                return {
                    ...i,
                    completedQuantity: newQty,
                    isCompleted: isItemDone,
                    remark: isItemDone ? resolveCompletedItemRemark(i.remark) : i.remark,
                };
            }
            return i;
        });

        const safeData = sanitizeFirestoreData({ items: updatedItems });
        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, safeData);
        setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, items: updatedItems } : j));
    };

    const handleCompleteItem = async (jobId: string, itemId: string) => {
        const job = jobOrders.find(j => j.id === jobId);
        const item = job?.items?.find(i => i.id === itemId);
        if (!item) return;
        await handleUpdateCompletedQuantity(jobId, itemId, item.quantity);
    };

    const handlePassPreRentalInspection = async (jobId: string, itemId: string) => {
        if (!canAdvanceStages) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to pass workshop inspection.",
                variant: "destructive",
            });
            return;
        }
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;
        const item = job.items?.find(i => i.id === itemId);
        if (!item) return;

        const allStageIds = sortedWorkshopStages.map(s => s.id);
        const updatedItems = (job.items || []).map(i => {
            if (i.id === itemId) {
                return {
                    ...i,
                    completedStages: Array.from(new Set([...(i.completedStages || []), ...allStageIds])),
                    completedQuantity: i.quantity,
                    isCompleted: true,
                    remark: resolveCompletedItemRemark(i.remark),
                    preRentalInspected: true,
                    preRentalInspectedAt: new Date().toISOString(),
                    preRentalInspectedBy: loggedInUser?.name || 'Workshop Engineer',
                };
            }
            return i;
        });

        const safeData = sanitizeFirestoreData({ items: updatedItems });
        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, safeData);
        setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, items: updatedItems } : j));
        toast({ title: 'Pre-Rental Inspection Passed', description: `${item.description} inspected and cleared for dispatch.` });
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

    const handleOpenWorkshopReturnInspectionDialog = (job: JobOrder, item: JobOrderItem) => {
        setReturnInspectionJob(job);
        setReturnInspectionItem(item);
        setReturnInspectionCondition(item.returnCondition || 'Good (Ready for Stock / Re-Rent)');
        setReturnInspectionNotes(item.returnInspectionNotes || '');
        setReturnInspectionWaybillFile(null);
        setReturnInspectionProgress(0);
        setIsReturnInspectionDialogOpen(true);
    };

    const handleConfirmWorkshopReturnInspection = async () => {
        if (!returnInspectionJob || !returnInspectionItem || !loggedInUser?.businessId) {
            toast({ title: 'Error', description: 'Missing required inspection data.', variant: 'destructive' });
            return;
        }

        setIsProcessingReturnInspection(true);
        setReturnInspectionProgress(0);

        try {
            let uploadedFilePath = returnInspectionItem.returnDocumentPath || '';
            if (returnInspectionWaybillFile) {
                const folderPath = `${returnInspectionJob.customerName}/${returnInspectionJob.jobOrderNumber}/returns`;
                const newFileName = `${Date.now()}-${returnInspectionWaybillFile.name}`;
                const renamedFile = new File([returnInspectionWaybillFile], newFileName, { type: returnInspectionWaybillFile.type });
                uploadedFilePath = `${folderPath}/${newFileName}`;
                await uploadFile(loggedInUser.businessId, folderPath, renamedFile, setReturnInspectionProgress);
            }

            await runTransaction(db, async (transaction) => {
                const jobRef = doc(db, 'job_orders', returnInspectionJob.id);
                const jobDoc = await transaction.get(jobRef);
                if (!jobDoc.exists()) throw new Error("Job order not found.");

                const jobData = jobDoc.data() as JobOrder;
                let targetInvId = returnInspectionItem.inventoryItemId;
                if (!targetInvId && returnInspectionItem.description) {
                    const norm = returnInspectionItem.description.trim().toLowerCase();
                    targetInvId = inventory.find(i => i.name?.trim().toLowerCase() === norm)?.id;
                }

                let invRef;
                let invDoc;
                if (targetInvId) {
                    invRef = doc(db, 'inventory', targetInvId);
                    invDoc = await transaction.get(invRef);
                }

                const updatedItems = jobData.items.map(item => {
                    if (item.id === returnInspectionItem.id) {
                        return {
                            ...item,
                            returned: true,
                            returnPendingInspection: false,
                            returnInspected: true,
                            returnInspectedAt: new Date().toISOString(),
                            returnInspectedBy: loggedInUser?.name || 'Workshop Engineer',
                            returnCondition: returnInspectionCondition,
                            returnInspectionNotes: returnInspectionNotes,
                            returnDocumentPath: uploadedFilePath || item.returnDocumentPath || '',
                            inventoryItemId: targetInvId || item.inventoryItemId,
                        };
                    }
                    return item;
                });

                const returnMovement: JobMovement = {
                    id: `mv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                    date: new Date().toISOString(),
                    type: 'Return',
                    recipientName: `${returnInspectionJob.customerName} → Workshop`,
                    recipientAddress: 'Workshop Inspection Yard',
                    details: `Returned from ${returnInspectionJob.customerName}. Workshop Inspected (${returnInspectionCondition}) by ${loggedInUser?.name || 'Workshop Engineer'}.${returnInspectionNotes ? ` Remarks: ${returnInspectionNotes}` : ''}`,
                    items: [`${returnInspectionItem.description} (Qty: ${returnInspectionItem.quantity})`],
                };

                const nextMovements = [...(jobData.movements || []), returnMovement];

                transaction.update(jobRef, sanitizeFirestoreData({
                    items: updatedItems,
                    movements: nextMovements,
                }));

                if (invRef && invDoc?.exists()) {
                    const currentStock = Number(invDoc.data().quantity) || 0;
                    transaction.update(invRef, { quantity: currentStock + returnInspectionItem.quantity });
                }

                setJobOrders(prev => prev.map(j => j.id === returnInspectionJob.id ? { ...j, items: updatedItems, movements: nextMovements } : j));
            });

            toast({
                title: 'Return Inspected & Confirmed',
                description: `${returnInspectionItem.description} confirmed returned (${returnInspectionCondition}) and restocked into inventory.`,
            });
            setIsReturnInspectionDialogOpen(false);
            setReturnInspectionJob(null);
            setReturnInspectionItem(null);
        } catch (error: any) {
            console.error("Return inspection error:", error);
            toast({ title: 'Error Confirming Return', description: error.message, variant: 'destructive' });
        } finally {
            setIsProcessingReturnInspection(false);
            setReturnInspectionProgress(0);
        }
    };

    const handleJobAction = async (jobId: string, newStatus: JobOrder['status']) => {
        if (!canAdvanceStages) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to change or complete job status.",
                variant: "destructive",
            });
            return;
        }
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) {
            toast({ title: "Error", description: "Job order not found.", variant: "destructive" });
            return;
        }

        if (newStatus === 'Completed' || newStatus === 'Rented Out') {
            try {
                await runTransaction(db, async (transaction) => {
                    const jobRef = doc(db, 'job_orders', jobId);
                    const itemsFromInventory = job.items.filter(item => item.inventoryItemId);

                    if (itemsFromInventory.length > 0) {
                         const inventoryChecks = await Promise.all(
                            itemsFromInventory.map(async (item) => {
                                if (!item.inventoryItemId) {
                                    throw new Error(`Item "${item.description}" is not a valid stock item.`);
                                }
                                const invRef = doc(db, 'inventory', item.inventoryItemId);
                                const invDoc = await transaction.get(invRef);
                                if (!invDoc.exists()) {
                                    throw new Error(`Inventory item "${item.description}" not found.`);
                                }
                                const inventoryItem = invDoc.data() as InventoryItem;
                                // Allow stock deduction even if quantity drops below zero (deficit stock)
                                return { ref: invRef, newQuantity: (inventoryItem.quantity || 0) - item.quantity };
                            })
                        );

                        inventoryChecks.forEach(update => {
                            transaction.update(update.ref, { quantity: update.newQuantity });
                        });
                    }
                    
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

                    const completedItemsPayload = (job.items || []).map(it => ({
                        ...it,
                        completedQuantity: it.quantity,
                        isCompleted: true,
                        remark: resolveCompletedItemRemark(it.remark),
                        ...(job.type === 'Rental' ? { preRentalInspected: true } : {}),
                    }));

                    transaction.update(jobRef, sanitizeFirestoreData({ status: newStatus, items: completedItemsPayload }));
                });

                const localCompletedItems = (job.items || []).map(it => ({
                    ...it,
                    completedQuantity: it.quantity,
                    isCompleted: true,
                    remark: resolveCompletedItemRemark(it.remark),
                    ...(job.type === 'Rental' ? { preRentalInspected: true } : {}),
                }));
                setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, status: newStatus, items: localCompletedItems } : j));
                toast({ title: `Job ${newStatus}`, description: "The job status has been updated and inventory deducted." });
            } catch (error: any) {
                  console.error("Application error:", error);
                toast({ title: `Error Updating Job`, description: error.message, variant: "destructive" });
            }
        } else {
            await updateDoc(doc(db, 'job_orders', jobId), { status: newStatus });
            toast({ title: `Job ${newStatus}`, description: "The job status has been updated." });
        }
    };


    const handleOpenUploadDialog = (job: JobOrder) => {
        setSelectedJobForUpload(job);
        setIsUploadDialogOpen(true);
    };

    const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!selectedJobForUpload) return;
      const jobRef = doc(db, 'job_orders', selectedJobForUpload.id);
      const updatedDocs = [...(selectedJobForUpload.requestDocuments || []), ...uploadedPaths];
      updateDoc(jobRef, { requestDocuments: updatedDocs });
      setJobOrders(prev => prev.map(jo => jo.id === selectedJobForUpload.id ? { ...jo, requestDocuments: updatedDocs } : jo));
      toast({ title: 'Upload Complete', description: 'Your documents have been added to the job order.' });
    };
    
    const handleToggleComplaintStatus = async (complaintId: string, currentStatus: 'Open' | 'Resolved') => {
        const newStatus = currentStatus === 'Open' ? 'Resolved' : 'Open';
        try {
            await updateComplaint(complaintId, { status: newStatus });
            toast({ title: `Complaint marked as ${newStatus}` });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error updating status", description: error.message, variant: "destructive" });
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
        setSelectedJobForTask(job);
        setEditingTask({ ...EMPTY_TASK, jobOrderId: job.id, assignedToIds: [] });
        setDueTime("17:00");
        setIsTaskDialogOpen(true);
    };

    const handleSaveTask = async () => {
        if (!editingTask || !loggedInUser?.businessId || !editingTask.description || !editingTask.assignedToIds || editingTask.assignedToIds.length === 0 || !editingTask.dueDate) {
            toast({ title: "Missing Information", description: "Please fill out all required task fields, including assigning at least one user.", variant: "destructive" });
            return;
        }

        const [hours, minutes] = dueTime.split(':').map(Number);
        const finalDueDate = new Date(editingTask.dueDate);
        finalDueDate.setUTCHours(hours, minutes, 0, 0);

        const taskData: Omit<Task, 'id' | 'businessId'> = {
            description: editingTask.description,
            jobOrderId: editingTask.jobOrderId || "",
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

    const handleCallbackTask = async (task: Task) => {
        if (task.status !== 'Pending') {
            toast({ title: "Cannot Callback", description: "Only pending tasks can be called back.", variant: 'destructive' });
            return;
        }
        await updateTask(task.id, { assignedToIds: [] });
        toast({ title: "Task Called Back", description: "The task has been un-assigned and can be re-assigned." });
    };

    const handleOpenWaybillDialog = (jobOrder: JobOrder) => {
        setWaybillJobOrder(jobOrder);
        const initialSelected: Record<string, boolean> = {};
        const initialQuantities: Record<string, number> = {};
        (jobOrder.items || []).forEach(item => {
            const completedUnits = item.completedQuantity ?? (item.isCompleted ? item.quantity : 0);
            const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
            const available = Math.max(0, completedUnits - delivered);
            if (available > 0) {
                initialSelected[item.id] = true;
                initialQuantities[item.id] = available;
            } else {
                initialSelected[item.id] = false;
                initialQuantities[item.id] = item.quantity;
            }
        });

        // If no items were selected (e.g. all marked delivered), select all so user can re-waybill
        const anySelected = Object.values(initialSelected).some(Boolean);
        if (!anySelected && (jobOrder.items || []).length > 0) {
            (jobOrder.items || []).forEach(item => {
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
                const completedUnits = item.completedQuantity ?? (item.isCompleted ? item.quantity : 0);
                const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
                const available = Math.max(0, completedUnits - delivered);
                const requestedQty = waybillItemQuantities[item.id] ?? (available > 0 ? available : item.quantity);
                const maxAllowed = available > 0 ? available : item.quantity;
                const finalQty = Math.max(1, Math.min(requestedQty, maxAllowed));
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
            toast({ title: "Partner Details Required", description: "Please enter partner details.", variant: "destructive" });
            return;
        }

        setActiveHistoryRecord(null);
        setSessionHistoryId(null);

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

    const handleResetItemDelivery = async (itemId: string) => {
        if (!waybillJobOrder) return;
        try {
            const updatedItems = (waybillJobOrder.items || []).map(i =>
                i.id === itemId ? { ...i, waybilled: false, waybilledQuantity: 0 } : i
            );
            const safeData = sanitizeFirestoreData({ items: updatedItems });
            await updateDoc(doc(db, 'job_orders', waybillJobOrder.id), safeData);
            const updatedJob = { ...waybillJobOrder, ...safeData };
            setWaybillJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === updatedJob.id ? { ...j, ...safeData } : j));
            setSelectedWaybillItems(prev => ({ ...prev, [itemId]: true }));
            const itemQty = updatedItems.find(i => i.id === itemId)?.quantity || 1;
            setWaybillItemQuantities(prev => ({ ...prev, [itemId]: itemQty }));
            toast({ title: "Delivery Reset", description: "Item ready for re-delivery." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
    };

    const handleResetAllItemDeliveries = async () => {
        if (!waybillJobOrder) return;
        try {
            const updatedItems = (waybillJobOrder.items || []).map(i => ({
                ...i,
                waybilled: false,
                waybilledQuantity: 0
            }));
            const safeData = sanitizeFirestoreData({ items: updatedItems, movements: [] });
            await updateDoc(doc(db, 'job_orders', waybillJobOrder.id), safeData);
            const updatedJob = { ...waybillJobOrder, ...safeData };
            setWaybillJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === updatedJob.id ? { ...j, ...safeData } : j));
            const allSelected: Record<string, boolean> = {};
            const allQtys: Record<string, number> = {};
            updatedItems.forEach(i => {
                allSelected[i.id] = true;
                allQtys[i.id] = i.quantity;
            });
            setSelectedWaybillItems(allSelected);
            setWaybillItemQuantities(allQtys);
            toast({ title: "All Deliveries Reset", description: "All items ready for waybill generation." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
    };

    const handleReopenGeneratedHistory = (job: JobOrder, record: GeneratedDocumentRecord) => {
        setActiveHistoryRecord(record);
        setSessionHistoryId(record.id);
        if (record.recipientType) {
            setWaybillRecipientType(record.recipientType);
        }

        const snap = record.jobOrderSnapshot || {};
        const snapshotItems: JobOrderItem[] = (record.items && record.items.length > 0)
            ? record.items
            : (snap.items || job.items || []);

        let historicalRentalDays: number | null | undefined = undefined;
        if (snap.rentalDays !== undefined) {
            historicalRentalDays = snap.rentalDays;
        } else if (record.rentalDays !== undefined) {
            historicalRentalDays = record.rentalDays;
        } else if (job.type === 'Rental') {
            const hasItemDays = snapshotItems.some(it => it.rentalDays && it.rentalDays > 0);
            historicalRentalDays = hasItemDays ? snapshotItems.find(it => it.rentalDays && it.rentalDays > 0)?.rentalDays : null;
        }

        const historicalJobOrder: JobOrder = {
            ...job,
            ...snap,
            id: job.id,
            jobOrderNumber: snap.jobOrderNumber || job.jobOrderNumber,
            type: snap.type || job.type,
            items: snapshotItems,
            rentalDays: historicalRentalDays !== undefined 
                ? (historicalRentalDays && historicalRentalDays > 0 ? historicalRentalDays : undefined) 
                : undefined,
            rentalStartDate: snap.rentalStartDate !== undefined ? snap.rentalStartDate : (record.rentalStartDate || (historicalRentalDays ? job.rentalStartDate : undefined)),
            rentalEndDate: snap.rentalEndDate !== undefined ? snap.rentalEndDate : (record.rentalEndDate || (historicalRentalDays ? job.rentalEndDate : undefined)),
            rentalCharges: (snap.rentalCharges !== undefined && snap.rentalCharges !== null) ? snap.rentalCharges : ((record.rentalCharges !== undefined && record.rentalCharges !== null) ? record.rentalCharges : (record.type === 'Quote' ? [] : (job.rentalCharges || []))),
            discount: snap.discount !== undefined ? snap.discount : (record.discount !== undefined ? record.discount : 0),
            discountPercentage: snap.discountPercentage !== undefined ? snap.discountPercentage : (record.discountPercentage !== undefined ? record.discountPercentage : 0),
            vat: snap.vat !== undefined ? snap.vat : (record.vat !== undefined ? record.vat : null),
            vatPercentage: snap.vatPercentage !== undefined ? snap.vatPercentage : (record.vatPercentage !== undefined ? record.vatPercentage : null),
            finalCost: (snap.finalCost !== undefined && snap.finalCost !== null) ? snap.finalCost : (record.finalCost ?? 0),
            customerName: record.recipientName || snap.customerName || job.customerName,
            customerAddress: record.recipientAddress || snap.customerAddress || job.customerAddress,
            poNumber: record.poNumber || snap.poNumber || job.poNumber,
        };

        setDocumentToPrint({
            jobOrder: historicalJobOrder,
            type: record.type as 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice',
            items: snapshotItems,
            recipientType: record.recipientType || undefined,
            recipientName: record.recipientName || historicalJobOrder.customerName || undefined,
            recipientAddress: record.recipientAddress || historicalJobOrder.customerAddress || undefined,
            remark: record.remark || undefined,
            generatedDate: record.date,
        });
        setIsPrintDialogOpen(true);
    };

    const saveGeneratedDocumentToHistory = async (
        actionType: 'PDF' | 'Excel' | 'Saved',
        extra?: { pdfUrl?: string; pdfPath?: string; forceNew?: boolean }
    ) => {
        if (!documentToPrint) return null;
        const latestJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || documentToPrint.jobOrder;
        const isFirstSaveInSession = !sessionHistoryId && !activeHistoryRecord;
        const recordId = (!extra?.forceNew && sessionHistoryId) ? sessionHistoryId : `gen_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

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

        const jobSnapshot: any = {
            id: latestJob.id,
            jobOrderNumber: latestJob.jobOrderNumber,
            type: documentToPrint.jobOrder.type || latestJob.type,
            status: latestJob.status,
            date: latestJob.date,
            customerName: documentToPrint.recipientName || latestJob.customerName || null,
            customerAddress: documentToPrint.recipientAddress || latestJob.customerAddress || null,
            customerId: latestJob.customerId || null,
            contactPerson: latestJob.contactPerson || null,
            rentalDays: snapshotRentalDays ?? null,
            rentalStartDate: documentToPrint.jobOrder.rentalStartDate || latestJob.rentalStartDate || null,
            rentalEndDate: documentToPrint.jobOrder.rentalEndDate || latestJob.rentalEndDate || null,
            rentalCharges: documentToPrint.jobOrder.rentalCharges ? JSON.parse(JSON.stringify(documentToPrint.jobOrder.rentalCharges)) : (latestJob.rentalCharges ? JSON.parse(JSON.stringify(latestJob.rentalCharges)) : []),
            discount: documentToPrint.jobOrder.discount ?? latestJob.discount ?? 0,
            discountPercentage: documentToPrint.jobOrder.discountPercentage ?? latestJob.discountPercentage ?? 0,
            vat: documentToPrint.jobOrder.vat ?? latestJob.vat ?? 0,
            vatPercentage: documentToPrint.jobOrder.vatPercentage ?? latestJob.vatPercentage ?? 0,
            finalCost: documentToPrint.jobOrder.finalCost ?? latestJob.finalCost ?? 0,
            currency: documentToPrint.jobOrder.currency || latestJob.currency || 'NGN',
            exchangeRate: documentToPrint.jobOrder.exchangeRate ?? latestJob.exchangeRate ?? 1,
            items: sanitizedSnapshotItems,
        };

        const newRecord: GeneratedDocumentRecord = {
            id: recordId,
            type: documentToPrint.type,
            date: (!extra?.forceNew && activeHistoryRecord?.date) ? activeHistoryRecord.date : new Date().toISOString(),
            generatedById: loggedInUser?.id || null,
            generatedByName: loggedInUser?.name || 'Staff',
            documentNumber: `${documentToPrint.type.toUpperCase()}-${latestJob.jobOrderNumber}`,
            items: sanitizedSnapshotItems,
            totalItemsInJob: (documentToPrint.jobOrder.items || latestJob.items || []).length,
            recipientType: documentToPrint.type === 'Waybill' ? (documentToPrint.recipientType || waybillRecipientType || 'Customer') : null,
            recipientName: documentToPrint.recipientName || latestJob.customerName || null,
            recipientAddress: documentToPrint.recipientAddress || latestJob.customerAddress || null,
            remark: documentToPrint.remark || null,
            action: actionType,
            pdfUrl: extra?.pdfUrl || activeHistoryRecord?.pdfUrl || null,
            pdfPath: extra?.pdfPath || activeHistoryRecord?.pdfPath || null,
            headerStyle: (businessProfile?.headerStyle || 'standard') as 'standard' | 'banner',
            jobOrderSnapshot: jobSnapshot,
            rentalDays: snapshotRentalDays ?? null,
            rentalStartDate: jobSnapshot.rentalStartDate ?? null,
            rentalEndDate: jobSnapshot.rentalEndDate ?? null,
            rentalCharges: jobSnapshot.rentalCharges || [],
            discount: jobSnapshot.discount ?? 0,
            discountPercentage: jobSnapshot.discountPercentage ?? 0,
            vat: jobSnapshot.vat ?? 0,
            vatPercentage: jobSnapshot.vatPercentage ?? 0,
            finalCost: jobSnapshot.finalCost ?? 0,
        };

        const existingHistory = latestJob.generatedHistory || [];
        const updatedHistory = existingHistory.some(h => h.id === recordId)
            ? existingHistory.map(h => h.id === recordId ? newRecord : h)
            : [...existingHistory, newRecord];

        const updateData: Record<string, any> = {
            generatedHistory: updatedHistory,
        };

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

            const movement: JobMovement = {
                id: uid(),
                waybillId: recordId,
                date: new Date().toISOString(),
                type: effRecipientType,
                recipientName: documentToPrint.recipientName || latestJob.customerName,
                recipientAddress: documentToPrint.recipientAddress || latestJob.customerAddress || 'N/A',
                details: documentToPrint.remark || (effRecipientType === 'Partner' ? `Sent to partner for specialized work.` : `Delivered to customer.`),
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
        setJobOrders(prev => prev.map(j => j.id === latestJob.id ? { ...j, ...safeUpdateData } : j));
        setSessionHistoryId(recordId);
        return newRecord;
    };

    const handleSaveToHistoryOnly = async (forceNew = false) => {
        if (!documentToPrint) return;
        if ((documentToPrint.items || []).length === 0) {
            toast({ title: "No Items Selected", description: "Please select at least one item before saving to history.", variant: "destructive" });
            return;
        }
        setIsSavingHistory(true);
        try {
            const saved = await saveGeneratedDocumentToHistory('Saved', { forceNew });
            if (saved) {
                setActiveHistoryRecord(saved);
                toast({
                    title: "Saved to Generated History",
                    description: `${saved.type} (${saved.items.length} of ${saved.totalItemsInJob || saved.items.length} item(s)) saved to Job #${documentToPrint.jobOrder.jobOrderNumber}.`,
                });
            }
        } catch (err: any) {
            toast({ title: "Failed to Save History", description: err.message, variant: "destructive" });
        } finally {
            setIsSavingHistory(false);
        }
    };

    const handlePrintDocument = () => {
        if (!printRef.current || !documentToPrint) return;
        const docTitle = `${documentToPrint.type}-${documentToPrint.jobOrder.jobOrderNumber}`;
        printHtmlElement(printRef.current, docTitle);
    };

    const handleGeneratePdf = async () => {
        if (!printRef.current || !documentToPrint || !loggedInUser?.businessId) return;
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
            const pdfBlob = pdf.output('blob');
            const fileName = `${documentToPrint.type}-${documentToPrint.jobOrder.jobOrderNumber}.pdf`;
            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, filePath);

            await saveGeneratedDocumentToHistory('PDF', { pdfUrl: url, pdfPath: filePath });

            setIsWaybillDialogOpen(false);
            setWaybillJobOrder(null);

            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Processing PDF", description: error.message, variant: "destructive" });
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
                <head><meta charset="utf-8"><style>table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid black; padding: 5px; } .no-border { border: none; }</style></head>
                <body>${content}</body></html>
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
            setIsWaybillDialogOpen(false);
            setWaybillJobOrder(null);

            toast({ title: "Excel Downloaded & Saved to History" });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingExcel(false);
        }
    };


    return (
        <div className="space-y-8">
            <PageHeader
                title={workshopSettings?.pageTitle || "WorkFlow"}
                description="Overview of all jobs currently in progress."
            >
                {workflowNotificationCount > 0 && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Jobs currently in progress in the workshop">
                        <Wrench className="h-3.5 w-3.5 text-amber-600 animate-pulse" />
                        <span>{workflowNotificationCount} In Progress</span>
                    </Badge>
                )}
                <Button
                    onClick={handleOpenNewWorkshopJob}
                    className="gap-2 bg-primary text-primary-foreground font-semibold"
                    size="sm"
                    disabled={!canManageJobOrders}
                    title={!canManageJobOrders ? "Permission required: Create & Manage Job Orders" : "Create New Workshop Job Order"}
                >
                    <PlusCircle className="h-4 w-4" />
                    <span>New Job</span>
                </Button>
            </PageHeader>

            <div className="space-y-6">
                {jobOrderDetails.length > 0 && (
                    <div className="space-y-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                            <Input
                                value={workshopSearchQuery}
                                onChange={(e) => setWorkshopSearchQuery(e.target.value)}
                                placeholder="Search anything: Job #, Customer, Item name, Serial #, PO #, Status, or Remark..."
                                className="pl-9 pr-24 h-10 bg-background"
                            />
                            {workshopSearchQuery.trim().length > 0 && (
                                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                                    <Badge variant="secondary" className="text-[11px] font-medium px-2 py-0.5">
                                        {filteredJobOrderDetails.length} / {jobOrderDetails.length}
                                    </Badge>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                        onClick={() => setWorkshopSearchQuery("")}
                                        title="Clear search"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-3 rounded-lg border">
                            <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                                <span>Total In Progress: <strong className="text-foreground font-semibold">{jobOrderDetails.length}</strong></span>
                                <span>•</span>
                                <span>Partially Completed: <strong className="text-amber-600 dark:text-amber-400 font-semibold">{jobOrderDetails.filter(j => j.items.some(i => getEffectiveItemCompletedQty(j, i) > 0) && !j.items.every(i => getEffectiveItemCompletedQty(j, i) >= i.quantity)).length}</strong></span>
                                <span>•</span>
                                <span>Ready to Complete: <strong className="text-green-600 dark:text-green-400 font-semibold">{jobOrderDetails.filter(j => j.items.every(i => getEffectiveItemCompletedQty(j, i) >= i.quantity)).length}</strong></span>
                                <span>•</span>
                                <span>Return Inspections Required: <strong className="text-purple-600 dark:text-purple-400 font-semibold">{jobOrderDetails.filter(j => j.type === 'Rental' && j.items.some(i => i.returnPendingInspection)).length}</strong></span>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={toggleCollapseAll}
                                className="h-8 text-xs gap-1.5 self-start sm:self-auto"
                            >
                                <ChevronsUpDown className="h-3.5 w-3.5" />
                                <span>{(filteredJobOrderDetails.length > 0 && filteredJobOrderDetails.every(j => expandedJobIds.has(j.id))) ? "Collapse All Jobs" : "Expand All Jobs"}</span>
                            </Button>
                        </div>
                    </div>
                )}
                {filteredJobOrderDetails.length > 0 ? (
                    filteredJobOrderDetails.map(job => {
                        const allItemsIndividuallyCompleted = job.items.every(item => getEffectiveItemCompletedQty(job, item) >= item.quantity);
                        const hasCompletedItems = job.items.some(item => getEffectiveItemCompletedQty(job, item) > 0);
                        const allItemsDelivered = job.items.every(item => getEffectiveItemCustomerDeliveredQty(job, item) >= item.quantity);
                        const hasDeliveredItems = job.items.some(item => getEffectiveItemCustomerDeliveredQty(job, item) > 0);
                        const totalItemUnits = job.items.reduce((acc, i) => acc + (i.quantity || 1), 0);
                        const completedItemUnits = job.items.reduce((acc, i) => acc + getEffectiveItemCompletedQty(job, i), 0);
                        const deliveredItemUnits = job.items.reduce((acc, i) => acc + getEffectiveItemCustomerDeliveredQty(job, i), 0);
                        const isCollapsed = workshopSearchQuery.trim().length > 0 ? false : !expandedJobIds.has(job.id);
                        const lastMovement = job.movements && job.movements.length > 0 ? job.movements[job.movements.length - 1] : null;

                        return (
                            <Card key={job.id}>
                                <CardHeader className={isCollapsed ? "pb-4" : "pb-6"}>
                                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <CardTitle className="text-xl">
                                                    {job.type === 'Rental' ? 'Rental Order' : 'Job Order'} #{job.jobOrderNumber}
                                                </CardTitle>
                                                {job.type === 'Rental' ? (
                                                    <Badge className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs px-2.5 py-0.5 shadow-xs">
                                                        Rental Order
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 font-semibold text-xs px-2.5 py-0.5">
                                                        Non-Rental Order
                                                    </Badge>
                                                )}
                                                {job.type === 'Rental' && (
                                                    <Badge variant="outline" className="text-xs font-medium text-purple-700 border-purple-300 bg-purple-50">
                                                        {(job.rentalDays && job.rentalDays > 0) ? `${job.rentalDays} ${job.rentalDays === 1 ? 'Day' : 'Days'}` : 'Open-Ended'}
                                                    </Badge>
                                                )}
                                                {(job.authorizedSignatory || job.approvedById) && (
                                                    <Badge variant="outline" className="text-xs font-medium bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 gap-1" title="Authorized By">
                                                        <UserCheck className="h-3 w-3 text-emerald-600" />
                                                        <span>Authorized: {job.authorizedSignatory || users.find(u => u.id === job.approvedById)?.name || 'Admin'}</span>
                                                    </Badge>
                                                )}

                                                {/* Overall Completion / Inspection Badge */}
                                                {job.type === 'Rental' ? (
                                                    job.items.some(i => i.returnPendingInspection) ? (
                                                        <Badge className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1 shadow-xs animate-pulse">
                                                            <Undo2 className="h-3 w-3" />
                                                            <span>Return Inspection Required</span>
                                                        </Badge>
                                                    ) : job.items.length > 0 && job.items.every(i => i.returned) ? (
                                                        <Badge className="bg-teal-600 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1 shadow-xs">
                                                            <CheckCircle2 className="h-3 w-3" />
                                                            <span>All Returns Inspected</span>
                                                        </Badge>
                                                    ) : allItemsDelivered ? (
                                                        <Badge variant="outline" className="border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                            <Truck className="h-3 w-3" />
                                                            <span>On Rent (Customer Site)</span>
                                                        </Badge>
                                                    ) : allItemsIndividuallyCompleted ? (
                                                        <Badge className="bg-green-600 hover:bg-green-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1 shadow-xs">
                                                            <CheckCircle className="h-3 w-3" />
                                                            <span>Pre-Rental Inspected (Ready for Dispatch)</span>
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                            <Wrench className="h-3 w-3" />
                                                            <span>Pre-Rental Inspection Pending ({completedItemUnits}/{totalItemUnits})</span>
                                                        </Badge>
                                                    )
                                                ) : allItemsIndividuallyCompleted ? (
                                                    <Badge className="bg-green-600 hover:bg-green-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1 shadow-xs">
                                                        <CheckCircle className="h-3 w-3" />
                                                        <span>All Items Completed ({completedItemUnits}/{totalItemUnits})</span>
                                                    </Badge>
                                                ) : hasCompletedItems ? (
                                                    <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                        <Clock className="h-3 w-3" />
                                                        <span>Partially Completed ({completedItemUnits}/{totalItemUnits})</span>
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="outline" className="border-slate-300 text-slate-600 bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:bg-slate-900/40 font-normal text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                        <Clock className="h-3 w-3" />
                                                        <span>In Production</span>
                                                    </Badge>
                                                )}

                                                {/* Overall Delivery Badge */}
                                                {allItemsDelivered ? (
                                                    <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1 shadow-xs">
                                                        <Truck className="h-3 w-3" />
                                                        <span>All Delivered ({deliveredItemUnits}/{totalItemUnits})</span>
                                                    </Badge>
                                                ) : hasDeliveredItems ? (
                                                    <Badge variant="outline" className="border-sky-500 text-sky-700 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                        <Truck className="h-3 w-3" />
                                                        <span>Partially Delivered ({deliveredItemUnits}/{totalItemUnits})</span>
                                                    </Badge>
                                                ) : null}
                                            </div>
                                            <CardDescription className="mt-1">
                                                For {job.customerName}
                                                {job.contactPerson ? <span className="font-medium text-foreground"> • Contact: {job.contactPerson}</span> : null}
                                                {job.poNumber ? <span className="font-semibold text-primary"> • PO #: {job.poNumber}</span> : null}
                                            </CardDescription>
                                            {job.deadline && (
                                                <p className="text-sm text-muted-foreground mt-0.5">
                                                    Deadline: {format(new Date(job.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNowStrict(new Date(job.deadline), { addSuffix: true })})
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {job.type !== 'Rental' && allItemsIndividuallyCompleted && (
                                                <Button onClick={() => handleJobAction(job.id, 'Completed')} disabled={!canAdvanceStages} className="bg-green-600 hover:bg-green-700 text-white font-semibold shadow-sm">
                                                    <CheckCircle className="mr-2 h-4 w-4" /> Complete Job
                                                </Button>
                                            )}
                                            <Button variant="outline" size="sm" onClick={() => handleOpenWaybillDialog(job)} disabled={!hasCompletedItems}>
                                                <FileText className="mr-2 h-4 w-4" /> Generate Waybill
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                                onClick={() => handleOpenSignedWaybillUpload(job)}
                                                title="Upload Customer-Signed Waybill (links to an existing Customer Waybill or creates one from selected items & quantities)"
                                            >
                                                <Upload className="mr-2 h-4 w-4 text-emerald-600" /> Upload Signed Waybill
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={() => handleOpenTaskDialog(job)} disabled={!canManageTasks}>
                                                <ListChecks className="mr-2 h-4 w-4" /> Create Task
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={() => handleOpenUploadDialog(job)}>
                                                <UploadCloud className="mr-2 h-4 w-4" /> Upload Document
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => toggleJobCollapse(job.id)}
                                                className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground gap-1 border"
                                                title={isCollapsed ? "Expand Job Order" : "Collapse Job Order"}
                                            >
                                                <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", isCollapsed ? "-rotate-90" : "rotate-0")} />
                                                <span className="hidden sm:inline">{isCollapsed ? "Expand" : "Collapse"}</span>
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Collapsed summary strip */}
                                    {isCollapsed && (
                                        <div
                                            onClick={() => toggleJobCollapse(job.id)}
                                            title="Click to expand job order details"
                                            className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground bg-muted/30 hover:bg-muted/50 cursor-pointer transition-colors px-3 py-2 rounded-md"
                                        >
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <span><strong>{job.items.length}</strong> {job.items.length === 1 ? 'item' : 'items'}</span>
                                                <span>•</span>
                                                <span>Workshop: <strong className={allItemsIndividuallyCompleted ? "text-green-600 dark:text-green-400 font-semibold" : hasCompletedItems ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-foreground"}>{completedItemUnits} of {totalItemUnits} Completed</strong></span>
                                                <span>•</span>
                                                <span>Waybilled: <strong className={allItemsDelivered ? "text-blue-600 dark:text-blue-400 font-semibold" : hasDeliveredItems ? "text-sky-600 dark:text-sky-400 font-semibold" : "text-foreground"}>{deliveredItemUnits} of {totalItemUnits} Delivered</strong></span>
                                            </div>
                                            <button type="button" onClick={() => toggleJobCollapse(job.id)} className="text-xs text-primary font-medium hover:underline">
                                                Expand to view items & production workflow ↓
                                            </button>
                                        </div>
                                    )}
                                </CardHeader>
                                {!isCollapsed && (
                                <CardContent>
                                    {lastMovement && (
                                        <div className="mb-6 p-3 border rounded-md bg-primary/5 text-sm flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                                    <Truck className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <p className="font-semibold">Last Movement: Sent to {lastMovement.recipientName} ({lastMovement.type})</p>
                                                    <p className="text-xs text-muted-foreground">{format(new Date(lastMovement.date), "PPP")}</p>
                                                </div>
                                            </div>
                                            <Badge variant="outline" className="text-[10px]">{lastMovement.items.length} items moved</Badge>
                                        </div>
                                    )}

                                    {job.complaints.length > 0 && (
                                        <>
                                        <div>
                                            <h3 className="text-lg font-semibold mb-4 text-destructive">Callback & Complaint History</h3>
                                            <div className="space-y-4">
                                                {job.complaints.map(complaint => (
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
                                        <Separator className="my-6" />
                                        </>
                                    )}

                                    <div className="mb-6">
                                        <h3 className="text-lg font-semibold mb-3">WorkFlow Status</h3>
                                        <div className="space-y-4">
                                            {job.items.map(item => {
                                                const completedQty = getEffectiveItemCompletedQty(job, item);
                                                const deliveredQty = getEffectiveItemCustomerDeliveredQty(job, item);
                                                const allStagesChecked = sortedWorkshopStages.length === 0 || sortedWorkshopStages.every(s => (item.completedStages || []).includes(s.id));
                                                const isMultiQty = item.quantity > 1;

                                                return (
                                                    <div key={item.id} className="p-4 border rounded-lg bg-card">
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2 border-b">
                                                            <div>
                                                                <p className="font-semibold text-base">{item.description}</p>
                                                                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                                                                    <span>Total: <strong className="text-foreground">{item.quantity}</strong></span>
                                                                    <span>•</span>
                                                                    <span>Workshop: <strong className={completedQty >= item.quantity ? "text-green-600 dark:text-green-400 font-semibold" : completedQty > 0 ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-foreground"}>{completedQty} of {item.quantity} Completed</strong></span>
                                                                    <span>•</span>
                                                                    <span>Waybilled: <strong className={deliveredQty >= item.quantity ? "text-blue-600 dark:text-blue-400 font-semibold" : "text-foreground"}>{deliveredQty} of {item.quantity} Delivered</strong></span>
                                                                </div>
                                                            </div>
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                {/* Item Workshop Completion / Inspection Badge */}
                                                                {job.type === 'Rental' ? (
                                                                    item.returned ? (
                                                                        <Badge variant="outline" className="border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300 font-semibold text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                            <CheckCircle2 className="h-3 w-3 text-teal-600" />
                                                                            <span>Returned & Inspected</span>
                                                                        </Badge>
                                                                    ) : item.returnPendingInspection ? (
                                                                        <Badge variant="outline" className="border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 font-semibold text-xs px-2.5 py-0.5 flex items-center gap-1 animate-pulse">
                                                                            <Undo2 className="h-3 w-3" />
                                                                            <span>Return Inspection Pending</span>
                                                                        </Badge>
                                                                    ) : completedQty >= item.quantity ? (
                                                                        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                            <CheckCircle className="h-3 w-3" />
                                                                            <span>Pre-Rental Inspected (Passed)</span>
                                                                        </Badge>
                                                                    ) : (
                                                                        <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                            <Wrench className="h-3 w-3" />
                                                                            <span>Pre-Rental Prep Pending</span>
                                                                        </Badge>
                                                                    )
                                                                ) : completedQty >= item.quantity ? (
                                                                    <Badge variant="default" className="bg-green-600 hover:bg-green-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <CheckCircle className="h-3 w-3" />
                                                                        <span>Completed{item.quantity > 1 ? ` (${item.quantity}/${item.quantity})` : ''}</span>
                                                                    </Badge>
                                                                ) : completedQty > 0 ? (
                                                                    <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <Clock className="h-3 w-3" />
                                                                        <span>{completedQty} Completed • {item.quantity - completedQty} Pending</span>
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="outline" className="border-slate-300 text-slate-600 bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:bg-slate-900/40 font-normal text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <Clock className="h-3 w-3" />
                                                                        <span>{item.quantity} Pending</span>
                                                                    </Badge>
                                                                )}

                                                                {/* Item Waybill Delivery Badge */}
                                                                {deliveredQty >= item.quantity ? (
                                                                    <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <Truck className="h-3 w-3" />
                                                                        <span>Delivered{item.quantity > 1 ? ` (${item.quantity}/${item.quantity})` : ''}</span>
                                                                    </Badge>
                                                                ) : deliveredQty > 0 ? (
                                                                    <Badge variant="outline" className="border-sky-500 text-sky-700 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300 font-medium text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <Truck className="h-3 w-3" />
                                                                        <span>{deliveredQty} Delivered • {item.quantity - deliveredQty} Pending</span>
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="outline" className="border-slate-200 text-slate-500 bg-slate-50/60 dark:border-slate-800 dark:text-slate-400 dark:bg-slate-950/40 font-normal text-xs px-2.5 py-0.5 flex items-center gap-1">
                                                                        <Truck className="h-3 w-3" />
                                                                        <span>{item.quantity} Undelivered</span>
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                                                            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                                                                {sortedWorkshopStages.map((stage) => (
                                                                    <div key={stage.id} className="flex items-center space-x-2">
                                                                        <Checkbox
                                                                            id={`${job.id}-${item.id}-${stage.id}`}
                                                                            checked={(item.completedStages || []).includes(stage.id)}
                                                                            onCheckedChange={(checked) => handleStageToggle(job.id, item.id, stage.id, !!checked)}
                                                                            disabled={completedQty >= item.quantity || !canAdvanceStages}
                                                                            title={!canAdvanceStages ? "Permission required: Advance WorkFlow Production Stages" : undefined}
                                                                        />
                                                                        <label
                                                                            htmlFor={`${job.id}-${item.id}-${stage.id}`}
                                                                            className={`text-sm font-medium leading-none ${completedQty >= item.quantity || !canAdvanceStages ? 'text-muted-foreground' : ''}`}
                                                                        >
                                                                            {stage.name}
                                                                        </label>
                                                                    </div>
                                                                ))}
                                                                {sortedWorkshopStages.length > 0 && (
                                                                    <DropdownMenu>
                                                                        <DropdownMenuTrigger asChild>
                                                                            <Button
                                                                                type="button"
                                                                                variant="outline"
                                                                                size="sm"
                                                                                disabled={completedQty >= item.quantity || !canAdvanceStages}
                                                                                className="h-7 px-2.5 text-xs gap-1.5 font-medium"
                                                                            >
                                                                                <CheckSquare className="h-3.5 w-3.5 text-primary" />
                                                                                <span>Select Options</span>
                                                                                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                                                                            </Button>
                                                                        </DropdownMenuTrigger>
                                                                        <DropdownMenuContent align="start" className="w-64">
                                                                            {sortedWorkshopStages.map((_, idx) => {
                                                                                const isLast = idx === sortedWorkshopStages.length - 1;
                                                                                const prefixStages = sortedWorkshopStages.slice(0, idx + 1);
                                                                                const prefixIds = prefixStages.map(s => s.id);
                                                                                const names = prefixStages.map(s => s.name);
                                                                                const joinedNames = names.length === 1
                                                                                    ? names[0]
                                                                                    : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
                                                                                const isExactMatch = prefixIds.length === (item.completedStages || []).filter(id => sortedWorkshopStages.some(s => s.id === id)).length &&
                                                                                    prefixIds.every(id => (item.completedStages || []).includes(id));

                                                                                return (
                                                                                    <DropdownMenuItem
                                                                                        key={isLast ? 'select-all-stages' : `select-prefix-${idx}`}
                                                                                        onClick={() => handleSetCompletedStages(job.id, item.id, prefixIds)}
                                                                                        className="text-xs flex items-center justify-between gap-2 cursor-pointer"
                                                                                    >
                                                                                        <span className={isLast ? "font-semibold text-primary" : ""}>
                                                                                            {isLast ? `Select All Options (${joinedNames})` : `Select ${joinedNames}`}
                                                                                        </span>
                                                                                        {isExactMatch && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                                                                                    </DropdownMenuItem>
                                                                                );
                                                                            })}
                                                                            {(item.completedStages || []).length > 0 && (
                                                                                <>
                                                                                    <DropdownMenuSeparator />
                                                                                    <DropdownMenuItem
                                                                                        onClick={() => handleSetCompletedStages(job.id, item.id, [])}
                                                                                        className="text-xs text-muted-foreground cursor-pointer"
                                                                                    >
                                                                                        Clear Selection
                                                                                    </DropdownMenuItem>
                                                                                </>
                                                                            )}
                                                                        </DropdownMenuContent>
                                                                    </DropdownMenu>
                                                                )}
                                                            </div>
                                                            <div>
                                                                {!isMultiQty ? (
                                                                    completedQty >= item.quantity ? (
                                                                        <Badge variant="default"><CheckCircle className="mr-2 h-4 w-4" />{job.type === 'Rental' ? 'Pre-Rental Inspected' : 'Item Completed'}</Badge>
                                                                    ) : allStagesChecked ? (
                                                                        job.type === 'Rental' ? (
                                                                            <Button size="sm" onClick={() => handlePassPreRentalInspection(job.id, item.id)} disabled={!canAdvanceStages} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                                                                                <ClipboardCheck className="h-3.5 w-3.5" />
                                                                                <span>Pass Pre-Rental Inspection</span>
                                                                            </Button>
                                                                        ) : (
                                                                            <Button size="sm" onClick={() => handleCompleteItem(job.id, item.id)} disabled={!canAdvanceStages}>
                                                                                Complete Item
                                                                            </Button>
                                                                        )
                                                                    ) : null
                                                                ) : job.type === 'Rental' && !allStagesChecked && completedQty < item.quantity ? null : (
                                                                    <div className="flex items-center gap-2 bg-muted/40 p-1.5 rounded-md border text-xs">
                                                                        <span className="font-medium text-muted-foreground pl-1">Completed:</span>
                                                                        <div className="flex items-center gap-1">
                                                                            <Button
                                                                                size="icon"
                                                                                variant="outline"
                                                                                className="h-7 w-7 text-xs font-bold"
                                                                                disabled={!canAdvanceStages || completedQty <= 0}
                                                                                onClick={() => handleUpdateCompletedQuantity(job.id, item.id, completedQty - 1)}
                                                                                title="Decrease completed quantity"
                                                                            >
                                                                                -
                                                                            </Button>
                                                                            <span className="w-8 text-center font-bold text-sm">{completedQty}</span>
                                                                            <Button
                                                                                size="icon"
                                                                                variant="outline"
                                                                                className="h-7 w-7 text-xs font-bold"
                                                                                disabled={!canAdvanceStages || completedQty >= item.quantity || !allStagesChecked}
                                                                                onClick={() => handleUpdateCompletedQuantity(job.id, item.id, completedQty + 1)}
                                                                                title="Increase completed quantity"
                                                                            >
                                                                                +
                                                                            </Button>
                                                                        </div>
                                                                        <span className="text-muted-foreground pr-1">/ {item.quantity}</span>
                                                                        {completedQty < item.quantity && allStagesChecked && (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="secondary"
                                                                                className={job.type === 'Rental'
                                                                                    ? "h-7 text-xs px-2.5 font-medium bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                                                                                    : "h-7 text-xs px-2.5 font-medium bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 dark:bg-green-950 dark:text-green-300 dark:border-green-800"}
                                                                                disabled={!canAdvanceStages}
                                                                                onClick={() => job.type === 'Rental' ? handlePassPreRentalInspection(job.id, item.id) : handleUpdateCompletedQuantity(job.id, item.id, item.quantity)}
                                                                            >
                                                                                {job.type === 'Rental' ? (
                                                                                    <>
                                                                                        <ClipboardCheck className="h-3 w-3" />
                                                                                        <span>Pass Pre-Rental Inspection</span>
                                                                                    </>
                                                                                ) : 'Complete All'}
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Rental Inspection & Return Flow */}
                                                        {job.type === 'Rental' && (
                                                            <div className="pt-2 border-t mt-3">
                                                                {item.returnPendingInspection ? (
                                                                    <div className="p-3 rounded-lg border border-purple-300 bg-purple-50/70 dark:border-purple-800 dark:bg-purple-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                        <div className="space-y-1">
                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                <Badge className="bg-purple-600 text-white text-[10px] font-semibold animate-pulse">RETURN INSPECTION PENDING</Badge>
                                                                                <span className="text-xs font-semibold text-foreground">Equipment Returned to Workshop</span>
                                                                            </div>
                                                                            <p className="text-xs text-muted-foreground">
                                                                                Customer return received. Perform physical and operational inspection before confirming return and restocking inventory.
                                                                                {item.returnDocumentPath && (
                                                                                    <span className="ml-1">• <button type="button" onClick={() => handleOpenReturnWaybill(item.returnDocumentPath)} className="underline text-primary font-medium">View Customer Return Waybill</button></span>
                                                                                )}
                                                                            </p>
                                                                        </div>
                                                                        <Button size="sm" onClick={() => handleOpenWorkshopReturnInspectionDialog(job, item)} className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-1.5 shrink-0 shadow-xs">
                                                                            <ClipboardCheck className="h-3.5 w-3.5" />
                                                                            <span>Inspect & Confirm Return</span>
                                                                        </Button>
                                                                    </div>
                                                                ) : item.returned ? (
                                                                    <div className="flex items-center gap-2 flex-wrap text-xs bg-teal-50/60 dark:bg-teal-950/30 p-2 rounded border border-teal-200 dark:border-teal-900">
                                                                        <Badge variant="outline" className="border-teal-500 bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200 font-semibold gap-1">
                                                                            <CheckCircle2 className="h-3 w-3 text-teal-600" />
                                                                            <span>Returned & Inspected</span>
                                                                        </Badge>
                                                                        {item.returnCondition && (
                                                                            <span className="text-muted-foreground font-medium">Condition: <strong className="text-foreground">{item.returnCondition}</strong></span>
                                                                        )}
                                                                        {item.returnInspectedBy && (
                                                                            <span className="text-muted-foreground">• Inspector: <strong className="text-foreground">{item.returnInspectedBy}</strong></span>
                                                                        )}
                                                                        {item.returnDocumentPath && (
                                                                            <span>• <button type="button" onClick={() => handleOpenReturnWaybill(item.returnDocumentPath)} className="underline text-primary font-medium">Waybill</button></span>
                                                                        )}
                                                                    </div>
                                                                ) : deliveredQty > 0 ? (
                                                                    <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted-foreground">
                                                                        <span className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                                                                            <Truck className="h-3.5 w-3.5" />
                                                                            <span>Dispatched on rent. When equipment returns to workshop, click to inspect and confirm return.</span>
                                                                        </span>
                                                                        <Button size="sm" variant="outline" onClick={() => handleOpenWorkshopReturnInspectionDialog(job, item)} className="h-7 text-xs border-purple-300 text-purple-700 hover:bg-purple-50 dark:hover:bg-purple-950/50 gap-1.5">
                                                                            <Undo2 className="h-3.5 w-3.5" />
                                                                            <span>Receive Return & Inspect</span>
                                                                        </Button>
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    
                                    <Separator className="my-6" />

                                    <div>
                                        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                                            <h3 className="text-lg font-semibold flex items-center gap-2">
                                                <FileText className="h-5 w-5 text-primary" />
                                                Generated History
                                                <Badge variant="secondary" className="text-xs">
                                                    {(job.generatedHistory || []).length} Saved
                                                </Badge>
                                            </h3>
                                        </div>
                                        {(job.generatedHistory && job.generatedHistory.length > 0) ? (
                                            <div className="space-y-3 mb-6">
                                                {[...job.generatedHistory]
                                                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                                                    .map((rec) => {
                                                        const chronologicalIndex = (job.generatedHistory || []).findIndex(h => h.id === rec.id) + 1;
                                                        const totalJobItems = rec.totalItemsInJob || (job.items || []).length;
                                                        const includedCount = (rec.items || []).length;
                                                        const isCustomerWaybill = rec.type === 'Waybill' && rec.recipientType !== 'Partner';
                                                        const clientWbs = isCustomerWaybill ? getClientDeliveryWaybills(job) : [];
                                                        const trancheIdx = isCustomerWaybill ? clientWbs.findIndex(w => w.id === rec.id) : -1;
                                                        const signedDocs = isCustomerWaybill ? getSignedCustomerWaybills(job, rec.id).docs : [];
                                                        const signedDoc = signedDocs[0] || rec.signedWaybillDocument;
                                                        return (
                                                            <div
                                                                key={rec.id}
                                                                className="p-3 border rounded-lg bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                            >
                                                                <div className="space-y-1 flex-1 min-w-0">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <Badge variant="outline" className="font-semibold text-xs bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300">
                                                                            {rec.type}
                                                                        </Badge>
                                                                        <span className="text-xs font-mono font-semibold">
                                                                            {rec.documentNumber || `${rec.type.toUpperCase()}-${job.jobOrderNumber}`}
                                                                        </span>
                                                                        <Badge variant="secondary" className="text-[10px]">
                                                                            #{chronologicalIndex > 0 ? chronologicalIndex : 1} in Trail
                                                                        </Badge>
                                                                        <Badge variant="outline" className="text-[10px]">
                                                                            {includedCount} of {totalJobItems} item{totalJobItems === 1 ? '' : 's'}
                                                                        </Badge>
                                                                        {rec.type === 'Waybill' && rec.recipientType === 'Partner' && (
                                                                            <Badge variant="outline" className="text-[10px] bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-900 dark:text-slate-300">
                                                                                Movement (3rd Party)
                                                                            </Badge>
                                                                        )}
                                                                        {isCustomerWaybill && (
                                                                            <>
                                                                                <Badge variant="outline" className="text-[10px] bg-emerald-100 text-emerald-900 border-emerald-300 font-semibold dark:bg-emerald-950/50 dark:text-emerald-300">
                                                                                    Delivery • Tranche #{trancheIdx >= 0 ? trancheIdx + 1 : 1}
                                                                                </Badge>
                                                                                {signedDoc ? (
                                                                                    <Badge variant="outline" className="text-[10px] bg-green-100 text-green-900 border-green-400 font-semibold dark:bg-green-950/50 dark:text-green-300 flex items-center gap-1">
                                                                                        <CheckCircle className="h-3 w-3 text-green-600" />
                                                                                        Signed Copy Verified
                                                                                    </Badge>
                                                                                ) : (
                                                                                    <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300">
                                                                                        Awaiting Signed Copy
                                                                                    </Badge>
                                                                                )}
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                    <p className="text-xs text-muted-foreground">
                                                                        Generated on <strong className="text-foreground">{format(new Date(rec.date), "MMM d, yyyy 'at' h:mm a")}</strong>
                                                                        {rec.generatedByName ? ` • By: ${rec.generatedByName}` : ''}
                                                                        {rec.recipientName ? ` • Recipient: ${rec.recipientName}` : ''}
                                                                    </p>
                                                                    <div className="flex flex-wrap gap-1 pt-1">
                                                                        {(rec.items || []).map((it, idx) => (
                                                                            <Badge key={`${it.id}-${idx}`} variant="outline" className="text-[10px]">
                                                                                {(it as any).description || (it as any).name} (Qty: {it.quantity})
                                                                            </Badge>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                                                    {isCustomerWaybill && signedDocs.length > 0 && (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            className="h-8 text-xs gap-1.5 border-green-400 text-green-800 hover:bg-green-50 dark:border-green-700 dark:text-green-300"
                                                                            onClick={() => handlePreviewDocuments(signedDocs, 0)}
                                                                            title="View customer-signed copy(ies)"
                                                                        >
                                                                            <Eye className="h-3.5 w-3.5 text-green-600" />
                                                                            <span>{signedDocs.length > 1 ? `View Signed (${signedDocs.length})` : 'View Signed'}</span>
                                                                        </Button>
                                                                    )}
                                                                    {isCustomerWaybill && (
                                                                        <Button
                                                                            size="sm"
                                                                            variant={signedDoc ? "ghost" : "outline"}
                                                                            className={`h-8 text-xs gap-1.5 ${signedDoc ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300' : 'border-amber-400 text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300'}`}
                                                                            onClick={() => handleOpenSignedWaybillUpload(job, rec)}
                                                                            title={signedDoc ? "Replace signed copy" : "Upload signed waybill copy for this delivery tranche"}
                                                                        >
                                                                            <Upload className="h-3.5 w-3.5" />
                                                                            <span>{signedDoc ? 'Replace Signed' : 'Upload Signed'}</span>
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        size="sm"
                                                                        variant="default"
                                                                        className="h-8 text-xs gap-1.5 shrink-0"
                                                                        onClick={() => handleReopenGeneratedHistory(job, rec)}
                                                                    >
                                                                        <Download className="h-3.5 w-3.5" />
                                                                        <span>Preview & Re-Download</span>
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                            </div>
                                        ) : (
                                            <p className="text-sm text-muted-foreground text-center py-4 italic mb-4">
                                                No generated documents saved yet for this job order.
                                            </p>
                                        )}
                                    </div>

                                    <Separator className="my-6" />

                                    <div>
                                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2"><History className="h-5 w-5" /> Movement Log</h3>
                                        <div className="space-y-4">
                                            {job.movements && job.movements.length > 0 ? (
                                                job.movements.map((mv, i) => (
                                                    <div key={mv.id} className="relative pl-6 border-l-2 border-primary/20 pb-4 last:pb-0">
                                                        <div className="absolute -left-[9px] top-0 h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                                                            <div className="h-2 w-2 rounded-full bg-white" />
                                                        </div>
                                                        <div className="text-xs font-semibold uppercase text-primary">{mv.type} MOVEMENT - {format(new Date(mv.date), "MMM d, yyyy h:mm a")}</div>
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

                                    <Separator className="my-6" />

                                    <div>
                                        <h3 className="text-lg font-semibold mb-4">Task History</h3>
                                        <div className="space-y-2">
                                            {job.tasks.length > 0 ? (
                                                job.tasks.map(task => (
                                                     <Card key={task.id} className="bg-muted/30">
                                                        <CardContent className="p-3 text-sm">
                                                            <div className="flex justify-between items-start gap-4">
                                                                <div>
                                                                    <p><span className="font-semibold">Task:</span> {task.description}</p>
                                                                    <p className="text-xs text-muted-foreground">
                                                                        Created by {task.createdByInfo?.name} on {format(new Date(task.createdAt), "MMM d")}
                                                                    </p>
                                                                </div>
                                                                <div className="text-right flex-shrink-0">
                                                                     <Button size="sm" variant="outline" onClick={() => handleCallbackTask(task)} disabled={task.status !== 'Pending'}>
                                                                        <RotateCcw className="mr-2 h-3 w-3"/> Callback
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            <div className="flex justify-between items-end mt-2">
                                                                <div>
                                                                    <p className="text-xs font-medium">Assigned To:</p>
                                                                    <p className="text-xs">{task.assigneesInfo.map(u => u.name).join(', ') || 'Unassigned'}</p>
                                                                </div>
                                                                <Badge variant={task.status === 'Completed' ? 'default' : 'secondary'}>{task.status}</Badge>
                                                            </div>
                                                        </CardContent>
                                                    </Card>
                                                ))
                                            ) : (
                                                <p className="text-sm text-muted-foreground text-center pt-4">No tasks created for this job yet.</p>
                                            )}
                                        </div>
                                    </div>

                                    <Separator className="my-6" />
                                    
                                    <div>
                                        <h3 className="text-lg font-semibold mb-4">Associated Requests</h3>
                                        <div className="space-y-2">
                                            {job.requests.length > 0 ? (
                                                job.requests.map(req => (
                                                    <button key={req.id} onClick={() => handleOpenRequestDetails(req)} className="w-full text-left p-2 border rounded-md text-sm hover:bg-accent/50 transition-colors">
                                                        <div className="flex items-center gap-2">
                                                            <FileText className="h-4 w-4 text-muted-foreground" />
                                                            <span>Request from {req.requesterName}</span>
                                                        </div>
                                                        <p className="text-xs text-muted-foreground mt-1 pl-6">{format(new Date(req.date), 'MMM d, yyyy')} - {req.description || "No description."}</p>
                                                    </button>
                                                ))
                                            ) : (
                                                <p className="text-sm text-muted-foreground text-center pt-4 italic">No requests for this job.</p>
                                            )}
                                        </div>
                                    </div>
                                    
                                    <Separator className="my-6" />

                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-4">
                                            <h3 className="text-lg font-semibold">All Documents</h3>
                                            {job.documents.length > 1 && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 text-xs gap-1"
                                                    onClick={() => handlePreviewDocuments(job.documents, 0)}
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    <span>Preview All ({job.documents.length})</span>
                                                </Button>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            {job.documents.length > 0 ? (
                                                job.documents.map((docItem, dIdx) => (
                                                    <div key={docItem.path} className="flex items-center justify-between p-2 border rounded-md">
                                                        <div className="flex items-center gap-2 text-sm overflow-hidden">
                                                            <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                            <div className="flex flex-col overflow-hidden">
                                                                <span className="truncate flex-1 font-medium">{docItem.path.split('/').pop()}</span>
                                                                <span className="text-xs text-muted-foreground">{docItem.source}</span>
                                                            </div>
                                                        </div>
                                                        {documentUrls[docItem.path] ? (
                                                            <div className="flex items-center gap-1 flex-shrink-0">
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() => handlePreviewDocuments(job.documents, dIdx)}
                                                                >
                                                                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Preview
                                                                </Button>
                                                                <Button variant="ghost" size="sm" asChild>
                                                                    <a href={documentUrls[docItem.path]} target="_blank" rel="noopener noreferrer"><LinkIcon className="mr-1.5 h-3.5 w-3.5" /> Tab</a>
                                                                </Button>
                                                            </div>
                                                        ) : <Loader2 className="h-4 w-4 animate-spin flex-shrink-0"/>}
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-sm text-muted-foreground text-center pt-4 italic">No public documents for this job.</p>
                                            )}
                                        </div>
                                    </div>

                                </CardContent>
                                )}
                            </Card>
                        )
                    })
                ) : workshopSearchQuery.trim().length > 0 && jobOrderDetails.length > 0 ? (
                    <Card className="h-48 flex items-center justify-center">
                        <div className="text-center text-muted-foreground space-y-2">
                            <h3 className="text-lg font-semibold">No Matching Jobs or Items</h3>
                            <p className="text-sm">No workshop job orders or items matched "{workshopSearchQuery}".</p>
                            <Button type="button" variant="outline" size="sm" onClick={() => setWorkshopSearchQuery("")}>
                                Clear Search
                            </Button>
                        </div>
                    </Card>
                ) : (
                    <Card className="h-64 flex items-center justify-center">
                        <div className="text-center text-muted-foreground">
                            <h3 className="text-lg font-semibold">No Jobs in Progress</h3>
                            <p>Move a job order to the WorkFlow to see it here.</p>
                        </div>
                    </Card>
                )}
            </div>

            {/* Request Details Dialog */}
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
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {selectedRequest?.items.map(item => (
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
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>

                        <div className="flex items-center justify-between p-2.5 bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-md text-xs text-blue-800 dark:text-blue-300">
                            <span>Usage auditing and stock return verification are managed on the Usage Inspection page.</span>
                            <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-700 hover:text-blue-900 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40" onClick={() => { setRequestDetailsOpen(false); router.push('/usage-inspection'); }}>
                                Open Usage Inspection
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <DocumentUploadDialog
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                jobOrder={selectedJobForUpload}
                onUploadComplete={handleUploadComplete}
            />

            <SignedWaybillUploadDialog
                isOpen={isSignedWaybillDialogOpen}
                onClose={() => {
                    setIsSignedWaybillDialogOpen(false);
                    setSignedWaybillTargetRec(null);
                    setSignedWaybillJob(null);
                }}
                jobOrder={signedWaybillJob}
                initialTargetWaybill={signedWaybillTargetRec}
                businessId={loggedInUser?.businessId}
                loggedInUserName={loggedInUser?.name}
                onJobOrderUpdated={(updated) => {
                    setJobOrders(prev => prev.map(j => j.id === updated.id ? updated : j));
                    setSignedWaybillJob(updated);
                }}
                onPreviewDocument={handlePreviewSignedWaybill}
                onPreviewDocuments={handlePreviewDocuments}
            />

            <MultiDocumentPreviewModal
                isOpen={isDocPreviewOpen}
                onOpenChange={setIsDocPreviewOpen}
                files={previewFiles}
                initialIndex={previewFileIndex}
                zIndexClassName="z-[90]"
            />

            {/* Create Task Dialog */}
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

            {/* Waybill Tracking Dialog */}
            <Dialog open={isWaybillDialogOpen} onOpenChange={setIsWaybillDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Generate Waybill & Track Movement</DialogTitle>
                        <DialogDescription>Specify the recipient and items for this physical movement.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-2">
                        <div className="space-y-4">
                            <h4 className="font-semibold text-sm border-b pb-1">1. Recipient Information</h4>
                            <RadioGroup value={waybillRecipientType} onValueChange={(v: any) => setWaybillRecipientType(v)} className="flex gap-4">
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="Customer" id="dest-customer-ws" />
                                    <Label htmlFor="dest-customer-ws" className="font-normal">Original Customer</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="Partner" id="dest-partner-ws" />
                                    <Label htmlFor="dest-partner-ws" className="font-normal">Third-Party Partner</Label>
                                </div>
                            </RadioGroup>

                            {waybillRecipientType === 'Partner' ? (
                                <div className="grid gap-4 p-4 border rounded-md bg-muted/30">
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
                                <div className="p-4 border rounded-md bg-muted/30 text-sm">
                                    <p><span className="font-semibold">Recipient:</span> {waybillJobOrder?.customerName}</p>
                                    <p className="text-muted-foreground mt-1"><MapPin className="h-3 w-3 inline mr-1" />{waybillJobOrder?.customerAddress || 'Address not set'}</p>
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
                            <div className="space-y-2">
                                {waybillJobOrder?.items.map(item => {
                                    const completedUnits = item.completedQuantity ?? (item.isCompleted ? item.quantity : 0);
                                    const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
                                    const available = Math.max(0, completedUnits - delivered);
                                    const isAvailable = available > 0;
                                    const isSelected = selectedWaybillItems[item.id] || false;
                                    const currentQty = waybillItemQuantities[item.id] ?? (isAvailable ? available : item.quantity);

                                    return (
                                        <div key={item.id} className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md border", isSelected ? "border-primary/50 bg-primary/5" : "bg-card")}>
                                            <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                                                <Checkbox
                                                    id={`waybill-item-ws-${item.id}`}
                                                    checked={isSelected}
                                                    onCheckedChange={() => handleWaybillItemToggle(item.id)}
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <label htmlFor={`waybill-item-ws-${item.id}`} className="text-sm font-medium leading-none block cursor-pointer">
                                                        {item.description}
                                                    </label>
                                                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                                                        <span>Total: <strong className="text-foreground">{item.quantity}</strong></span>
                                                        <span>•</span>
                                                        <span>Completed: <strong className="text-foreground">{completedUnits}</strong></span>
                                                        <span>•</span>
                                                        <span>Delivered: <strong className="text-foreground">{delivered}</strong></span>
                                                        <span>•</span>
                                                        <span>Ready to Move: <strong className={available > 0 ? "text-green-600 dark:text-green-400 font-semibold" : "text-foreground"}>{available}</strong></span>
                                                        {delivered >= item.quantity && (
                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-700 border-amber-300 bg-amber-50 font-normal">
                                                                Previously Delivered
                                                            </Badge>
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
                                                    <Label htmlFor={`qty-ws-input-${item.id}`} className="text-xs text-muted-foreground whitespace-nowrap">Qty to Move:</Label>
                                                    <Input
                                                        id={`qty-ws-input-${item.id}`}
                                                        type="number"
                                                        min={1}
                                                        max={available > 0 ? available : item.quantity}
                                                        value={currentQty}
                                                        onChange={(e) => {
                                                            const val = parseInt(e.target.value) || 1;
                                                            const maxLimit = available > 0 ? available : item.quantity;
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
                                {(waybillJobOrder?.items || []).length === 0 && (
                                    <p className="text-sm text-muted-foreground text-center py-4">No items on this job order.</p>
                                )}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsWaybillDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmWaybillGeneration}>Confirm Movement & Print</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Print Preview Dialog */}
            <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 flex-wrap">
                            <span>Print Preview: {documentToPrint?.type}</span>
                            {activeHistoryRecord && (
                                <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 text-xs font-medium">
                                    Historical Snapshot • {format(new Date(activeHistoryRecord.date), "MMM d, yyyy h:mm a")}
                                </Badge>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {activeHistoryRecord
                                ? `Viewing saved ${activeHistoryRecord.type} snapshot generated on ${format(new Date(activeHistoryRecord.date), "MMMM d, yyyy 'at' h:mm a")} (${activeHistoryRecord.items.length} of ${activeHistoryRecord.totalItemsInJob || (documentToPrint?.jobOrder?.items || []).length} items).`
                                : "Review the document before saving to Generated History, printing, or downloading."}
                        </DialogDescription>
                    </DialogHeader>

                    {(documentToPrint?.jobOrder?.items || []).length > 0 && (
                        <div className="space-y-2 border rounded-md p-3 bg-muted/20 my-2">
                            <div className="flex items-center justify-between">
                                <Label className="font-semibold text-xs flex items-center gap-1.5">
                                    <CheckSquare className="h-3.5 w-3.5 text-primary" />
                                    Select Items to include in {documentToPrint?.type} ({(documentToPrint?.items || []).length}/{(documentToPrint?.jobOrder?.items || []).length} selected):
                                </Label>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                                {(documentToPrint?.jobOrder?.items || []).map((item) => {
                                    const isSelected = (documentToPrint?.items || []).some(it => it.id === item.id);
                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-center space-x-2 text-xs p-1.5 rounded border bg-background hover:bg-muted/50 cursor-pointer"
                                            onClick={() => {
                                                if (!documentToPrint) return;
                                                const currentItems = documentToPrint.items || [];
                                                const nextItems = isSelected
                                                    ? currentItems.filter(it => it.id !== item.id)
                                                    : [...currentItems, item];
                                                setDocumentToPrint({ ...documentToPrint, items: nextItems });
                                            }}
                                        >
                                            <Checkbox
                                                id={`print-item-ws-${item.id}`}
                                                checked={isSelected}
                                                onCheckedChange={() => {
                                                    if (!documentToPrint) return;
                                                    const currentItems = documentToPrint.items || [];
                                                    const nextItems = isSelected
                                                        ? currentItems.filter(it => it.id !== item.id)
                                                        : [...currentItems, item];
                                                    setDocumentToPrint({ ...documentToPrint, items: nextItems });
                                                }}
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                            <label
                                                htmlFor={`print-item-ws-${item.id}`}
                                                className="flex-1 truncate cursor-pointer text-xs"
                                            >
                                                <span className="font-medium">{item.description}</span>
                                                <span className="text-muted-foreground ml-1">(Qty: {item.quantity})</span>
                                            </label>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    <div className="flex-1 min-h-0">
                        <ScrollArea className="h-full bg-secondary rounded-md p-4">
                            <div className="flex justify-center">
                                {documentToPrint && (
                                    <PrintableDocument 
                                        ref={printRef} 
                                        data={documentToPrint.jobOrder} 
                                        type={documentToPrint.type} 
                                        items={documentToPrint.items} 
                                        customInvoiceNumber={activeHistoryRecord?.documentNumber || undefined}
                                        selectedBankAccounts={activeHistoryRecord?.selectedBankAccounts as any}
                                        selectedTaxes={
                                            documentToPrint.type === 'Waybill'
                                                ? []
                                                : (activeHistoryRecord?.selectedTaxes as any)
                                        }
                                        hidePrices={!canViewFinancials || Boolean(activeHistoryRecord?.hidePrices)}
                                        recipientName={documentToPrint.recipientName}
                                        recipientAddress={documentToPrint.recipientAddress}
                                        waybillRemark={documentToPrint.remark}
                                        generatedDate={documentToPrint.generatedDate}
                                        headerStyle={activeHistoryRecord?.headerStyle || undefined}
                                        hideInvoicePaymentStatus={activeHistoryRecord?.hideInvoicePaymentStatus !== undefined && activeHistoryRecord.hideInvoicePaymentStatus !== null ? Boolean(activeHistoryRecord.hideInvoicePaymentStatus) : true}
                                        hideRentalTotal={Boolean(activeHistoryRecord?.hideRentalTotal)}
                                    />
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                            <Button
                                variant="secondary"
                                onClick={() => handleSaveToHistoryOnly(Boolean(activeHistoryRecord))}
                                disabled={isSavingHistory}
                            >
                                {isSavingHistory ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                                {activeHistoryRecord ? 'Save as New History Entry' : 'Save to History'}
                            </Button>
                            <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel}>
                                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4"/>}
                                Download Excel
                            </Button>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="secondary" onClick={handlePrintDocument}>
                                <Printer className="mr-2 h-4 w-4 text-emerald-600" />
                                Print
                            </Button>
                            <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                                {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                                {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* New Workshop Job Dialog */}
            <Dialog open={isNewJobModalOpen} onOpenChange={setIsNewJobModalOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <span>Create Workshop Job Order</span>
                            <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                                Direct to WorkFlow
                            </Badge>
                        </DialogTitle>
                    </DialogHeader>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                        {/* LEFT COLUMN */}
                        <div className="space-y-4">
                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-job-type" className="text-right">Job Type</Label>
                                <Select
                                    value={workshopJobType}
                                    onValueChange={(value: 'Order' | 'Rental') =>
                                        setWorkshopJobType(value)
                                    }
                                >
                                    <SelectTrigger id="ws-job-type" className="col-span-3">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Order">Non-Rental Order</SelectItem>
                                        <SelectItem value="Rental">Rental Order</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {workshopJobType === 'Rental' && (
                                <RentalPeriodRatePicker
                                    startDate={workshopRentalStartDate}
                                    endDate={workshopRentalEndDate}
                                    rentalDays={workshopRentalDays}
                                    ratePerDay={workshopRentalRatePerDay}
                                    currency={currency}
                                    onRangeChange={(start, end, days) => {
                                        setWorkshopRentalStartDate(start);
                                        setWorkshopRentalEndDate(end);
                                        setWorkshopRentalDays(days);
                                        setWorkshopItems(prev => (prev || []).map(it => ({
                                            ...it,
                                            rentalDays: days > 0 ? days : undefined,
                                        })));
                                    }}
                                    onRateChange={(rate) => {
                                        const prevRate = workshopRentalRatePerDay;
                                        setWorkshopRentalRatePerDay(rate);
                                        setWorkshopItems(prev => (prev || []).map(it => ({
                                            ...it,
                                            price: it.price === undefined || it.price === 0 || it.price === prevRate ? rate : it.price,
                                        })));
                                    }}
                                />
                            )}

                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-job-number" className="text-right">Job #</Label>
                                <div className="col-span-3 flex items-center gap-2">
                                    <Input
                                        id="ws-job-number"
                                        value={workshopJobNumber}
                                        onChange={(e) => setWorkshopJobNumber(e.target.value)}
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="icon"
                                        onClick={() => {
                                            const nextNum = generateJobOrderNumber({
                                                businessName: businessProfile?.name,
                                                customerName: workshopCustomerName,
                                                date: workshopDate,
                                                existingJobOrders: jobOrders,
                                            });
                                            setWorkshopJobNumber(nextNum);
                                        }}
                                        title="Regenerate Job Number"
                                    >
                                        <RefreshCw className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-4 items-center gap-4">
                                <div className="text-right">
                                    <Label htmlFor="ws-customer-name" className="text-right block">Customer</Label>
                                    <div className="flex items-center justify-end gap-1.5 mt-1">
                                        <Switch
                                            id="ws-multi-client-toggle"
                                            checked={isWorkshopMultiCustomer}
                                            onCheckedChange={setIsWorkshopMultiCustomer}
                                            className="scale-75"
                                        />
                                        <Label htmlFor="ws-multi-client-toggle" className="text-[10px] text-muted-foreground cursor-pointer whitespace-nowrap">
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
                                                    {workshopCustomerName || (isWorkshopMultiCustomer ? "Select clients..." : "Select or create customer...")}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                                <CommandInput 
                                                    placeholder={isWorkshopMultiCustomer ? "Search or select clients..." : "Search or type to create..."} 
                                                    onValueChange={setNewCustomerName}
                                                />
                                                <CommandList>
                                                    <CommandEmpty>
                                                        <Button variant="ghost" className="w-full" onClick={() => setIsNewCustomerDialogOpen(true)}>
                                                            Create &ldquo;{newCustomerName}&rdquo;
                                                        </Button>
                                                    </CommandEmpty>
                                                    <CommandGroup>
                                                        {customers.map(c => {
                                                            const currentIds = (workshopCustomerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                                            const currentNames = (workshopCustomerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                                            const isSelected = isWorkshopMultiCustomer
                                                                ? (currentIds.includes(c.id) || currentNames.some(n => n.toLowerCase() === c.name.toLowerCase()))
                                                                : (workshopCustomerId === c.id || workshopCustomerName?.trim().toLowerCase() === c.name.trim().toLowerCase());
                                                            return (
                                                            <CommandItem
                                                                key={c.id}
                                                                value={c.name}
                                                                onSelect={() => handleSelectWorkshopCustomer(c.id)}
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
                                        const clientList = (workshopCustomerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                        if (clientList.length > 1 || (isWorkshopMultiCustomer && clientList.length > 0)) {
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
                                                                    handleRemoveWorkshopCustomerByName(cName);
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
                                <Label htmlFor="ws-customer-address" className="text-right pt-2">Cust. Address</Label>
                                <Textarea
                                    id="ws-customer-address"
                                    value={workshopCustomerAddress}
                                    onChange={(e) => setWorkshopCustomerAddress(e.target.value)}
                                    className="col-span-3"
                                    placeholder="Customer address for billing/delivery..."
                                />
                            </div>

                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-contact-person" className="text-right">Contact Person</Label>
                                <Input
                                    id="ws-contact-person"
                                    value={workshopContactPerson}
                                    onChange={(e) => setWorkshopContactPerson(e.target.value)}
                                    className="col-span-3"
                                    placeholder="e.g. Engr. Johnson / Mrs. Sarah"
                                />
                            </div>

                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-po-number" className="text-right">PO No.</Label>
                                <Input
                                    id="ws-po-number"
                                    value={workshopPoNumber}
                                    onChange={(e) => setWorkshopPoNumber(e.target.value)}
                                    className="col-span-3"
                                    placeholder="e.g. PO-9824 (Client Purchase Order No.)"
                                />
                            </div>

                            <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                <Label htmlFor="ws-job-description" className="text-right pt-2">Description</Label>
                                <Textarea
                                    id="ws-job-description"
                                    value={workshopDescription}
                                    onChange={(e) => setWorkshopDescription(e.target.value)}
                                    className="col-span-3"
                                    placeholder="Provide a detailed description of the job..."
                                    required
                                />
                            </div>

                            <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                <Label htmlFor="ws-job-remark" className="text-right pt-2">General Remark</Label>
                                <Textarea
                                    id="ws-job-remark"
                                    value={workshopGeneralRemark}
                                    onChange={(e) => setWorkshopGeneralRemark(e.target.value)}
                                    className="col-span-3"
                                    placeholder="Add any general remarks for this job..."
                                />
                            </div>

                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-date" className="text-right">Date</Label>
                                <Input
                                    id="ws-date"
                                    type="date"
                                    value={workshopDate ? format(new Date(workshopDate), 'yyyy-MM-dd') : ''}
                                    onChange={(e) => {
                                        const newDateStr = e.target.value;
                                        setWorkshopDate(newDateStr);
                                        const nextNum = generateJobOrderNumber({
                                            businessName: businessProfile?.name,
                                            customerName: workshopCustomerName,
                                            date: newDateStr,
                                            existingJobOrders: jobOrders,
                                        });
                                        setWorkshopJobNumber(nextNum);
                                    }}
                                    className="col-span-3"
                                />
                            </div>

                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="ws-deadline" className="text-right">Deadline</Label>
                                <Input
                                    id="ws-deadline"
                                    type="date"
                                    value={workshopDeadline ? format(new Date(workshopDeadline), 'yyyy-MM-dd') : ''}
                                    onChange={(e) => setWorkshopDeadline(e.target.value)}
                                    className="col-span-3"
                                />
                            </div>
                        </div>

                        {/* RIGHT COLUMN */}
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label>Items</Label>
                                    <div className="flex items-center gap-2">
                                        {(workshopJobType === 'Quote' || workshopJobType === 'Rental') && (
                                            <Button
                                                size="sm"
                                                type="button"
                                                variant="outline"
                                                className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                                                onClick={() => setIsWorkshopPosOpen(true)}
                                            >
                                                <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                                                <span className="hidden sm:inline">Pick (POS)</span>
                                            </Button>
                                        )}
                                        <div className="flex items-center space-x-2">
                                            <Switch id="ws-direct-amount-mode" checked={isWorkshopDirectAmount} onCheckedChange={setIsWorkshopDirectAmount} />
                                            <Label htmlFor="ws-direct-amount-mode" className="text-sm">Direct Amount</Label>
                                        </div>
                                        {!isWorkshopDirectAmount && (
                                            <Button size="sm" variant="outline" type="button" onClick={() => handleOpenWorkshopItemDialog(null)}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                {isWorkshopDirectAmount ? (
                                    <div className="space-y-2 pt-2">
                                        <Label htmlFor="ws-direct-amount-job">Gross Job Cost ({currency})</Label>
                                        <Input
                                            id="ws-direct-amount-job"
                                            type="number"
                                            step="0.01"
                                            placeholder="Enter gross job cost"
                                            value={getWorkshopGrossSubtotal() || ''}
                                            onChange={(e) => {
                                                const gross = parseFloat(e.target.value) || 0;
                                                let discountAmt = workshopDiscount || 0;
                                                if (workshopDiscountPercentage !== undefined && workshopDiscountPercentage > 0) {
                                                    discountAmt = Math.round(((gross * workshopDiscountPercentage) / 100) * 100) / 100;
                                                    setWorkshopDiscount(discountAmt);
                                                }
                                                const net = Math.max(0, gross - discountAmt);
                                                let vatAmt = workshopVat || 0;
                                                if (workshopVatPercentage !== undefined && workshopVatPercentage > 0) {
                                                    vatAmt = Math.round(((net * workshopVatPercentage) / 100) * 100) / 100;
                                                    setWorkshopVat(vatAmt);
                                                }
                                                setWorkshopFinalCost(Math.round((net + vatAmt) * 100) / 100);
                                                setWorkshopItems([{
                                                    id: workshopItems[0]?.id || uid(),
                                                    serialNumber: '1',
                                                    description: workshopDescription || 'Direct Amount Entry',
                                                    quantity: 1,
                                                    price: gross,
                                                    remark: 'Direct Amount Entry',
                                                }]);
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
                                                        <TableHead>Description</TableHead>
                                                        <TableHead className="w-14 text-center">Qty</TableHead>
                                                        {workshopJobType === 'Rental' ? (
                                                            <>
                                                                <TableHead className="w-28 text-right">Rate / Day ({currency})</TableHead>
                                                                <TableHead className="w-16 text-center">Days</TableHead>
                                                                <TableHead className="w-24 text-right">Total ({currency})</TableHead>
                                                            </>
                                                        ) : (
                                                            canViewFinancials && (
                                                                <>
                                                                    <TableHead className="w-24 text-right">Price ({currency})</TableHead>
                                                                    <TableHead className="w-24 text-right">Total ({currency})</TableHead>
                                                                </>
                                                            )
                                                        )}
                                                        <TableHead className="text-right w-16">Actions</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {(workshopItems || []).length > 0 ? (
                                                        (workshopItems || []).map(item => (
                                                            <TableRow key={item.id}>
                                                                <TableCell className="text-xs">{item.serialNumber}</TableCell>
                                                                <TableCell className="text-xs font-medium">{item.description}</TableCell>
                                                                <TableCell className="text-xs text-center">{item.quantity}</TableCell>
                                                                {workshopJobType === 'Rental' ? (
                                                                    <>
                                                                        <TableCell className="text-right">
                                                                            <Input
                                                                                type="number"
                                                                                min="0"
                                                                                step="0.01"
                                                                                value={item.price || ''}
                                                                                onChange={(e) => handleUpdateWorkshopItemPrice(item.id, parseFloat(e.target.value) || 0)}
                                                                                placeholder="0.00"
                                                                                className="h-7 w-24 text-right text-xs ml-auto"
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell className="text-center">
                                                                            <Input
                                                                                type="number"
                                                                                min="0"
                                                                                placeholder="—"
                                                                                value={item.rentalDays !== undefined && item.rentalDays !== null && item.rentalDays > 0 ? item.rentalDays : (workshopRentalDays && workshopRentalDays > 0 ? workshopRentalDays : '')}
                                                                                onChange={(e) => handleUpdateWorkshopItemRentalDays(item.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))}
                                                                                className="h-7 w-14 text-center text-xs mx-auto"
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell className="text-right text-xs font-semibold">
                                                                            {currency}{((item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : 1))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                        </TableCell>
                                                                    </>
                                                                ) : (
                                                                    canViewFinancials && (
                                                                        <>
                                                                            <TableCell className="text-right text-xs">{currency}{(item.price || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                                            <TableCell className="text-right text-xs font-semibold">{currency}{((item.price || 0) * item.quantity).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                                        </>
                                                                    )
                                                                )}
                                                                <TableCell className="text-right">
                                                                    <Button variant="ghost" size="icon" type="button" onClick={() => handleOpenWorkshopItemDialog(item)}><Edit className="h-4 w-4" /></Button>
                                                                    <Button variant="ghost" size="icon" type="button" onClick={() => handleDeleteWorkshopItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                                </TableCell>
                                                            </TableRow>
                                                        ))
                                                    ) : (
                                                        <TableRow>
                                                            <TableCell colSpan={workshopJobType === 'Rental' ? 7 : (canViewFinancials ? 6 : 4)} className="h-24 text-center text-muted-foreground">No items added yet.</TableCell>
                                                        </TableRow>
                                                    )}
                                                </TableBody>
                                            </Table>
                                        </div>
                                        {canViewFinancials && (
                                            <div className="space-y-1 text-right text-xs text-muted-foreground pr-2 pt-1">
                                                {workshopJobType === 'Rental' ? (
                                                    <>
                                                        <div>Equipment Rental {(workshopRentalDays && workshopRentalDays > 0) ? `(${workshopRentalDays} day(s))` : '(Daily Rate)'}: {currency}{((workshopItems || []).length > 0 ? (workshopItems || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : 1)), 0) : (workshopRentalRatePerDay || 0)).toFixed(2)}</div>
                                                        {(workshopRentalCharges || []).length > 0 && (
                                                            <div>Other Charges: {currency}{(workshopRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0).toFixed(2)}</div>
                                                        )}
                                                        <div className="font-bold text-base text-foreground">
                                                            Total: {currency}{(((workshopItems || []).length > 0 ? (workshopItems || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((workshopRentalDays && workshopRentalDays > 0) ? workshopRentalDays : 1)), 0) : (workshopRentalRatePerDay || 0)) + (workshopRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)).toFixed(2)}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <div className="font-bold text-base text-foreground">Total: {currency}{(workshopItems || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0).toFixed(2)}</div>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            {workshopJobType === 'Rental' && (
                                <div className="space-y-2 pt-2 border-t">
                                    <div className="flex justify-between items-center">
                                        <Label className="font-semibold text-sm">Other Charges (e.g. LIH, Redress, Mob/Demob)</Label>
                                        <Button size="sm" variant="outline" type="button" onClick={handleAddWorkshopRentalCharge}>
                                            <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Charge
                                        </Button>
                                    </div>
                                    <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[180px] overflow-y-auto bg-muted/10">
                                        {(workshopRentalCharges || []).length > 0 ? (
                                            (workshopRentalCharges || []).map(charge => (
                                                <div key={charge.id} className="flex items-center gap-2">
                                                    <Input
                                                        placeholder="Charge Name (e.g. LIH / Replacement Cost)"
                                                        value={charge.name}
                                                        onChange={(e) => handleWorkshopRentalChargeChange(charge.id, 'name', e.target.value)}
                                                        className="h-8 flex-1 text-xs"
                                                    />
                                                    <div className="relative w-32">
                                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{currency}</span>
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                            value={charge.amount || ''}
                                                            onChange={(e) => handleWorkshopRentalChargeChange(charge.id, 'amount', parseFloat(e.target.value) || 0)}
                                                            className="h-8 pl-6 text-right text-xs"
                                                        />
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                        onClick={() => handleRemoveWorkshopRentalCharge(charge.id)}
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

                            {canViewFinancials && (
                                <>
                                    <div className="bg-muted/30 border rounded-lg p-3 space-y-3">
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span>Gross Subtotal:</span>
                                            <span className="font-semibold text-foreground text-sm font-mono">
                                                {currency}{getWorkshopGrossSubtotal().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between">
                                                    <Label className="text-xs flex items-center gap-1">
                                                        <Percent className="h-3 w-3 text-muted-foreground" /> Discount Given (%)
                                                    </Label>
                                                    {workshopDiscountPercentage !== undefined && workshopDiscountPercentage !== null && workshopDiscountPercentage > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={handleRemoveWorkshopDiscountPercentage}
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
                                                    value={workshopDiscountPercentage !== undefined && workshopDiscountPercentage !== null ? workshopDiscountPercentage : ''}
                                                    onChange={(e) => handleWorkshopDiscountPercentageChange(e.target.value)}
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
                                                    value={workshopDiscount !== undefined && workshopDiscount !== null ? workshopDiscount : ''}
                                                    onChange={(e) => handleWorkshopDiscountAmountChange(e.target.value)}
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
                                                            const isApplied = workshopVatPercentage !== undefined &&
                                                                workshopVatPercentage !== null &&
                                                                Math.abs(workshopVatPercentage - defTax.rate) < 0.01;
                                                            const taxLabel = defTax.name.includes(`${defTax.rate}%`) ? defTax.name : `${defTax.name} (${defTax.rate}%)`;
                                                            return (
                                                                <div key={defTax.id} className="flex items-center space-x-1.5">
                                                                    <Checkbox
                                                                        id={`ws-job-tax-${defTax.id}`}
                                                                        checked={isApplied}
                                                                        onCheckedChange={(checked) => {
                                                                            handleWorkshopVatPercentageChange(checked ? String(defTax.rate) : '');
                                                                        }}
                                                                    />
                                                                    <Label
                                                                        htmlFor={`ws-job-tax-${defTax.id}`}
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
                                                        {(workshopVatPercentage || workshopVat) ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleWorkshopVatPercentageChange('')}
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
                                                        value={workshopVatPercentage !== undefined && workshopVatPercentage !== null ? workshopVatPercentage : ''}
                                                        onChange={(e) => handleWorkshopVatPercentageChange(e.target.value)}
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
                                                        value={workshopVat !== undefined && workshopVat !== null ? workshopVat : ''}
                                                        onChange={(e) => handleWorkshopVatAmountChange(e.target.value)}
                                                        className="h-8 text-xs font-mono"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                                            <span>Net Job Total:</span>
                                            <span className="text-base text-primary font-mono">
                                                {currency}{Math.max(0, getWorkshopGrossSubtotal() - (workshopDiscount || 0) + (workshopVat || 0)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    </div>

                                    <Separator />

                                    <div className="space-y-2">
                                        <Label htmlFor="ws-payment-status">Payment Status</Label>
                                        <Select
                                            value={workshopPaymentStatus}
                                            onValueChange={(value: PaymentStatus) =>
                                                setWorkshopPaymentStatus(value)
                                            }
                                        >
                                            <SelectTrigger id="ws-payment-status">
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
                                            <Button size="sm" variant="outline" type="button" onClick={handleAddWorkshopPayment}>
                                                <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                                            </Button>
                                        </div>
                                        <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[160px] overflow-y-auto">
                                            {(workshopPayments || []).length > 0 ? (
                                                (workshopPayments || []).map(p => (
                                                    <div key={p.id} className="flex items-center gap-2">
                                                        <Input
                                                            type="date"
                                                            value={p.date ? format(new Date(p.date), 'yyyy-MM-dd') : ''}
                                                            onChange={(e) => handleWorkshopPaymentChange(p.id, 'date', new Date(e.target.value).toISOString())}
                                                            className="h-8"
                                                        />
                                                        <Input
                                                            type="number"
                                                            placeholder="Amount"
                                                            value={p.amount || ''}
                                                            onChange={(e) => handleWorkshopPaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)}
                                                            className="h-8"
                                                        />
                                                        <Select value={p.method} onValueChange={(value) => handleWorkshopPaymentChange(p.id, 'method', value)}>
                                                            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                            <SelectContent>
                                                                {(paymentTypes || []).map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemoveWorkshopPayment(p.id)}>
                                                            <XCircle className="h-4 w-4 text-destructive" />
                                                        </Button>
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
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        type="button"
                                        onClick={() => workshopFileInputRef.current?.click()}
                                        disabled={isUploadingWorkshopDoc}
                                        title="Attach File"
                                    >
                                        {isUploadingWorkshopDoc ? <Loader2 className="mr-0 lg:mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-0 lg:mr-1.5 h-3.5 w-3.5" />}
                                        <span className="hidden lg:inline">{isUploadingWorkshopDoc ? "Uploading..." : "Attach File"}</span>
                                    </Button>
                                    <input
                                        type="file"
                                        ref={workshopFileInputRef}
                                        onChange={handleWorkshopFileUpload}
                                        multiple
                                        className="hidden"
                                    />
                                </div>
                                <div className="space-y-1.5 rounded-md border p-2 min-h-[50px] max-h-[140px] overflow-y-auto bg-muted/20">
                                    {(workshopDocuments || []).length > 0 ? (
                                        (workshopDocuments || []).map((doc, idx) => (
                                            <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                                                <span className="truncate max-w-[280px] font-mono">
                                                    {typeof doc === 'string' ? (doc as string).split("/").pop() : doc.path.split("/").pop()}
                                                </span>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-6 w-6 text-destructive hover:bg-destructive/10"
                                                    onClick={() => handleRemoveWorkshopDocument(idx)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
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
                        <Button variant="outline" onClick={() => setIsNewJobModalOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveWorkshopJob} disabled={isSubmittingJob}>
                            {isSubmittingJob ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Pushing to WorkFlow...
                                </>
                            ) : (
                                "Save Job Order"
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Workshop Item Dialog */}
            <Dialog open={isWorkshopItemDialogOpen} onOpenChange={setIsWorkshopItemDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex justify-between items-center pr-6">
                            <DialogTitle>{editingWorkshopItem && workshopItems.some(i => i.id === editingWorkshopItem.id) ? "Edit Item" : "Add New Item"}</DialogTitle>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setIsWorkshopItemDialogOpen(false);
                                    setIsWorkshopSheetModalOpen(true);
                                }}
                                className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                                title="Paste multiple items via Sheet"
                            >
                                <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" />
                                <span className="hidden sm:inline">Sheet (Paste)</span>
                            </Button>
                        </div>
                    </DialogHeader>
                    {editingWorkshopItem && (
                        <div className="grid gap-4 py-4">
                            <div className="flex items-center space-x-2">
                                <input
                                    type="radio"
                                    id="ws-from-inventory-job"
                                    name="ws-item-source-job"
                                    checked={!isWorkshopManualItem}
                                    onChange={() => setIsWorkshopManualItem(false)}
                                />
                                <Label htmlFor="ws-from-inventory-job">Select from Inventory</Label>
                                <input
                                    type="radio"
                                    id="ws-manual-job"
                                    name="ws-item-source-job"
                                    checked={isWorkshopManualItem}
                                    onChange={() => setIsWorkshopManualItem(true)}
                                />
                                <Label htmlFor="ws-manual-job">Add Manually</Label>
                            </div>

                            {!isWorkshopManualItem ? (
                                <div className="space-y-2">
                                    <Label>Inventory Item</Label>
                                    <Popover open={workshopInventoryPopoverOpen} onOpenChange={setWorkshopInventoryPopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                aria-expanded={workshopInventoryPopoverOpen}
                                                className="w-full justify-between"
                                            >
                                                <span className="truncate">
                                                    {editingWorkshopItem.inventoryItemId
                                                        ? inventory?.find(i => i.id === editingWorkshopItem.inventoryItemId)?.name
                                                        : "Select an item..."}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <div className="p-2 border-b">
                                                <Input
                                                    placeholder="Search inventory..."
                                                    value={workshopInventorySearch}
                                                    onChange={(e) => setWorkshopInventorySearch(e.target.value)}
                                                    className="h-8"
                                                />
                                            </div>
                                            <ScrollArea className="h-64">
                                                <Accordion type="single" collapsible className="w-full">
                                                    {(inventoryCategories || []).map(category => {
                                                        const categoryItems = (inventory || []).filter(item => 
                                                            item.inventoryCategoryId === category.id &&
                                                            (workshopInventorySearch === '' || item.name.toLowerCase().includes(workshopInventorySearch.toLowerCase()))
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
                                                                                onClick={() => {
                                                                                    setEditingWorkshopItem(prev => prev ? ({
                                                                                        ...prev,
                                                                                        description: item.name,
                                                                                        inventoryItemId: item.id,
                                                                                        price: workshopJobType === 'Rental' ? (workshopRentalRatePerDay || 0) : (Number(item.price) || 0),
                                                                                        rentalDays: workshopJobType === 'Rental' ? (workshopRentalDays || undefined) : undefined,
                                                                                    }) : null);
                                                                                    setWorkshopInventoryPopoverOpen(false);
                                                                                }}
                                                                            >
                                                                                <div className="flex items-center gap-2">
                                                                                    <Check className={cn("h-4 w-4", editingWorkshopItem?.inventoryItemId === item.id ? "opacity-100" : "opacity-0")}/>
                                                                                    <div>
                                                                                        <p>{item.name}</p>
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
                                                {(inventory || []).filter(item => workshopInventorySearch !== '' && item.name.toLowerCase().includes(workshopInventorySearch.toLowerCase())).length === 0 && workshopInventorySearch !== '' && (
                                                    <p className="p-4 text-sm text-center text-muted-foreground">No items found for &ldquo;{workshopInventorySearch}&rdquo;.</p>
                                                )}
                                            </ScrollArea>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="ws-item-sn">S/N</Label>
                                            <Input
                                                id="ws-item-sn"
                                                value={editingWorkshopItem?.serialNumber || ''}
                                                onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, serialNumber: e.target.value } : null)}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="ws-item-part-no" className="flex items-center gap-1.5">
                                                Part Number <span className="text-[11px] text-muted-foreground font-normal">(Optional)</span>
                                            </Label>
                                            <Input
                                                id="ws-item-part-no"
                                                placeholder="e.g. PN-45920 or OEM-012"
                                                value={editingWorkshopItem?.partNumber || ''}
                                                onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, partNumber: e.target.value } : null)}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="ws-item-desc">Equipment Description</Label>
                                        <Textarea
                                            id="ws-item-desc"
                                            value={editingWorkshopItem?.description || ''}
                                            onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, description: e.target.value } : null)}
                                            required
                                        />
                                    </div>
                                </>
                            )}

                            <div className={cn("grid gap-4", (canViewFinancials || isWorkshopManualItem) ? (workshopJobType === 'Rental' ? "grid-cols-3" : "grid-cols-2") : "grid-cols-1")}>
                                <div className="space-y-2">
                                    <Label htmlFor="ws-item-qty">Quantity</Label>
                                    <Input
                                        id="ws-item-qty"
                                        type="number"
                                        min={1}
                                        value={editingWorkshopItem?.quantity || 1}
                                        onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, quantity: parseInt(e.target.value, 10) || 1 } : null)}
                                    />
                                </div>
                                {(canViewFinancials || isWorkshopManualItem) && (
                                    <div className="space-y-2">
                                        <Label htmlFor="ws-item-price">{workshopJobType === 'Rental' ? `Rate / Day (${currency})` : `Price (${currency})`}</Label>
                                        <Input
                                            id="ws-item-price"
                                            type="number"
                                            step="0.01"
                                            value={editingWorkshopItem?.price || 0}
                                            onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, price: parseFloat(e.target.value) || 0 } : null)}
                                        />
                                    </div>
                                )}
                                {workshopJobType === 'Rental' && (
                                    <div className="space-y-2">
                                        <Label htmlFor="ws-item-rental-days">Rental Days</Label>
                                        <Input
                                            id="ws-item-rental-days"
                                            type="number"
                                            min={0}
                                            placeholder="Blank / Open"
                                            value={editingWorkshopItem?.rentalDays !== undefined && editingWorkshopItem?.rentalDays !== null && editingWorkshopItem.rentalDays > 0 ? editingWorkshopItem.rentalDays : ''}
                                            onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, rentalDays: e.target.value === '' ? undefined : (parseInt(e.target.value, 10) || undefined) } : null)}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="ws-item-remark">Remark</Label>
                                <Textarea
                                    id="ws-item-remark"
                                    value={editingWorkshopItem?.remark || ''}
                                    onChange={(e) => setEditingWorkshopItem(prev => prev ? { ...prev, remark: e.target.value } : null)}
                                    placeholder="Status / notes..."
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsWorkshopItemDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveWorkshopItem}>Save Item</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Quick Customer Creation Dialog */}
            <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
                <DialogContent className="max-w-md">
                    <form onSubmit={handleSaveNewCustomer}>
                        <DialogHeader>
                            <DialogTitle className="text-lg font-bold">New Client / Customer</DialogTitle>
                            <DialogDescription className="text-xs">
                                Add a new customer to your database.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-3 py-3">
                            <div className="space-y-1">
                                <Label htmlFor="new-ws-cust-name" className="text-xs font-semibold">Customer / Company Name <span className="text-destructive">*</span></Label>
                                <Input
                                    id="new-ws-cust-name"
                                    value={newCustomerName}
                                    onChange={(e) => setNewCustomerName(e.target.value)}
                                    placeholder="e.g. Dangote Cement / Shell"
                                    className="h-9 text-xs"
                                    required
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setIsNewCustomerDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" size="sm">
                                Save Customer
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {isWorkshopPosOpen && (
                <InventoryPosPickerModal
                    isOpen={isWorkshopPosOpen}
                    onClose={() => setIsWorkshopPosOpen(false)}
                    onConfirm={handleConfirmWorkshopPosPicks}
                    title={
                        workshopJobType === 'Rental'
                            ? "Select Rental Equipment from Inventory (POS)"
                            : "Select Quote Items from Inventory (POS)"
                    }
                    description={
                        workshopJobType === 'Rental'
                            ? "Browse warehouse equipment and tools to add for rental."
                            : "Browse warehouse items and choose quantities for this quote."
                    }
                    hidePrice={!canViewFinancials}
                    initialItems={workshopItems.map(it => ({
                        inventoryItemId: it.inventoryItemId || null,
                        name: it.description,
                        quantity: it.quantity,
                        price: it.price || 0,
                    }))}
                />
            )}

            {isWorkshopSheetModalOpen && (
                <SheetPasteModal
                    isOpen={isWorkshopSheetModalOpen}
                    onClose={() => setIsWorkshopSheetModalOpen(false)}
                    onSave={handleSaveWorkshopSheetItems}
                    existingItems={workshopItems.map((it, idx) => ({
                        sn: it.serialNumber || String(idx + 1),
                        description: it.description,
                        unitPrice: it.price || 0,
                        quantity: it.quantity || 1,
                    }))}
                    currency={currency}
                    title="Workshop Job Sheet Items (Spreadsheet Option)"
                    description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row. Existing items are displayed so you can paste more below."
                />
            )}

            {/* Workshop Return Inspection Dialog */}
            <Dialog open={isReturnInspectionDialogOpen} onOpenChange={setIsReturnInspectionDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-purple-700 dark:text-purple-400">
                            <ClipboardCheck className="h-5 w-5" />
                            <span>Workshop Return Inspection & Confirmation</span>
                        </DialogTitle>
                        <DialogDescription>
                            Inspect returned equipment from {returnInspectionJob?.customerName} for Job #{returnInspectionJob?.jobOrderNumber}. Verify condition, record inspection observations, and confirm return to restock inventory.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-3 space-y-4 text-sm">
                        <div className="p-3 rounded-lg border bg-muted/40 space-y-1.5">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Equipment:</span>
                                <strong className="text-foreground text-right">{returnInspectionItem?.description}</strong>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Quantity:</span>
                                <span className="font-semibold">{returnInspectionItem?.quantity} unit(s)</span>
                            </div>
                            {returnInspectionItem?.serialNumber && (
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Serial / S/N:</span>
                                    <span className="font-mono text-xs">{returnInspectionItem.serialNumber}</span>
                                </div>
                            )}
                            {returnInspectionItem?.returnDocumentPath && (
                                <div className="flex justify-between pt-1 border-t text-xs">
                                    <span className="text-muted-foreground">Return Waybill:</span>
                                    <button type="button" onClick={() => handleOpenReturnWaybill(returnInspectionItem.returnDocumentPath)} className="underline text-primary font-medium flex items-center gap-1">
                                        <FileText className="h-3 w-3" /> View Uploaded Waybill
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="ws-return-condition">Equipment Condition</Label>
                            <select
                                id="ws-return-condition"
                                value={returnInspectionCondition}
                                onChange={(e) => setReturnInspectionCondition(e.target.value)}
                                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            >
                                <option value="Good (Ready for Stock / Re-Rent)">Good (Ready for Stock / Re-Rent)</option>
                                <option value="Cleaned & Serviced (Pass)">Cleaned & Serviced (Pass)</option>
                                <option value="Minor Wear / Acceptable">Minor Wear / Acceptable</option>
                                <option value="Damaged / Requires Workshop Repair">Damaged / Requires Workshop Repair</option>
                                <option value="Requires Recertification / Overhaul">Requires Recertification / Overhaul</option>
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="ws-return-notes">Inspection Notes & Findings</Label>
                            <Input
                                id="ws-return-notes"
                                value={returnInspectionNotes}
                                onChange={(e) => setReturnInspectionNotes(e.target.value)}
                                placeholder="e.g. Threads inspected and greased, hydro-test OK, body clean, all seals intact. Ready for re-rental."
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="ws-return-waybill">
                                {returnInspectionItem?.returnDocumentPath ? 'Update Return Waybill (Optional)' : 'Attach Customer Return Waybill'}
                            </Label>
                            <Input
                                id="ws-return-waybill"
                                type="file"
                                multiple
                                onChange={async (e) => {
                                    const combined = await combineUploadedFiles(e.target.files, 'workshop_return_waybill');
                                    setReturnInspectionWaybillFile(combined);
                                }}
                            />
                            {returnInspectionWaybillFile && (
                                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-1">
                                    <span className="truncate font-medium text-foreground">{returnInspectionWaybillFile.name}</span>
                                    <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px] gap-1 shrink-0" onClick={() => openLocalFileInNewTab(returnInspectionWaybillFile)}>
                                        <Eye className="h-3 w-3" /> Preview
                                    </Button>
                                </div>
                            )}
                        </div>

                        {isProcessingReturnInspection && <Progress value={returnInspectionProgress} />}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReturnInspectionDialogOpen(false)} disabled={isProcessingReturnInspection}>
                            Cancel
                        </Button>
                        <Button onClick={handleConfirmWorkshopReturnInspection} disabled={isProcessingReturnInspection} className="bg-purple-600 hover:bg-purple-700 text-white gap-2">
                            {isProcessingReturnInspection ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                            Confirm Return & Restock Inventory
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
