"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { format, isWithinInterval, startOfMonth, endOfMonth, differenceInDays, formatDistanceToNow, formatDistanceToNowStrict } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Printer, Eye, Truck, CheckCircle, UploadCloud, Loader2, Link as LinkIcon, Paperclip, FolderOpen, DollarSign, Wrench, EyeOff, Edit2, FileText, FileUp, CalendarIcon, Repeat, MessageSquareWarning, Check, XCircle, FileSignature, CircleOff, Briefcase, FileDown, ChevronsUpDown, Search, Undo2, CornerUpLeft, Download, Import, ListChecks, RefreshCw, RotateCcw, FileSpreadsheet, MapPin, History, ArrowRight } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage, Complaint, Task, User, Payment, PaymentStatus, BankAccount, JobMovement, Tax } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { collection, addDoc, updateDoc, deleteDoc, doc, runTransaction, query, where, getDocs, limit, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, getPublicUrl, deleteItem } from "@/lib/firebase-storage";
import { Progress } from "@/components/ui/progress";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { PrintableDocument } from "@/components/printable-document";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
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


const uid = () => `item_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_JOB_ORDER: Partial<JobOrder> = {
    jobOrderNumber: '',
    customerId: '',
    customerName: '',
    description: '',
    generalRemark: '',
    date: new Date().toISOString(),
    deadline: new Date(new Date().setDate(new Date().getDate() + 7)).toISOString(), // Default to 1 week
    type: 'Order',
    status: 'Not Started',
    paymentStatus: 'Unpaid',
    payments: [],
    items: [],
    requestDocuments: [],
    finalCost: 0,
    movements: [],
};

const EMPTY_JOB_ORDER_ITEM: JobOrderItem = {
    id: uid(),
    serialNumber: '1',
    description: '',
    quantity: 1,
    remark: 'Pending',
    price: 0,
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
    const isQuote = type === 'Quote';
    const isRental = type === 'Rental';
    
    let variant: "outline" | "secondary" = isQuote ? 'outline' : 'secondary';
    let Icon = isQuote ? FileSignature : Briefcase;
    if (isRental) {
        variant = 'secondary';
        Icon = Truck;
    }

    return (
        <Badge variant={variant} className="flex items-center gap-1.5">
            <Icon className="h-3 w-3" />
            {type}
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

export default function JobOrdersPage() {
    const { jobOrders, setJobOrders, customers, addCustomer, loggedInUser, requests, currency, users, paymentTypes, setRequests, complaints, addComplaint, updateComplaint, workshopSettings, inventory, inventoryCategories, tasks, addTask, updateTask, businessProfile, taxes } = useSettings();
    const [selectedJobOrder, setSelectedJobOrder] = useState<JobOrder | null>(null);
    const [isJobOrderDialogOpen, setIsJobOrderDialogOpen] = useState(false);
    const [editingJobOrder, setEditingJobOrder] = useState<Partial<JobOrder> | null>(null);

    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<JobOrderItem | null>(null);
    const [isManualItem, setIsManualItem] = useState(true);
    const [inventoryPopoverOpen, setInventoryPopoverOpen] = useState(false);
    const [inventorySearch, setInventorySearch] = useState("");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDirectAmount, setIsDirectAmount] = useState(false);
    
    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [jobForUpload, setJobForUpload] = useState<JobOrder | null>(null);
    
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    
    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    
    const [itemUsageOpen, setItemUsageOpen] = useState(false);
    const [editingRequestItem, setEditingRequestItem] = useState<RequestItem | null>(null);
    const [utilizedQuantity, setUtilizedQuantity] = useState<number>(0);

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [documentToPrint, setDocumentToPrint] = useState<{ jobOrder: JobOrder; type: 'Invoice' | 'Waybill' | 'Quote' | 'Full Report'; items: JobOrderItem[]; recipientName?: string; recipientAddress?: string; remark?: string } | null>(null);
    const [customInvoiceNumber, setCustomInvoiceNumber] = useState('');
    const [selectedBankIds, setSelectedBankIds] = useState<Set<string>>(new Set());
    const [selectedTaxIds, setSelectedTaxIds] = useState<Set<string>>(new Set());
    const [hidePricesInQuote, setHidePricesInQuote] = useState(false);

    const printRef = useRef<HTMLDivElement>(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);

    const [isCostingDialogOpen, setIsCostingDialogOpen] = useState(false);
    const [costingItems, setCostingItems] = useState<JobOrderItem[]>([]);
    const [totalCost, setTotalCost] = useState(0);
    const [costingPaymentStatus, setCostingPaymentStatus] = useState<PaymentStatus>('Unpaid');

    const [isCallbackDialogOpen, setIsCallbackDialogOpen] = useState(false);
    const [jobToCallBack, setJobToCallBack] = useState<JobOrder | null>(null);
    const [complaintSubject, setComplaintSubject] = useState("");
    const [complaintText, setComplaintText] = useState("");

    const [isWaybillDialogOpen, setIsWaybillDialogOpen] = useState(false);
    const [waybillJobOrder, setWaybillJobOrder] = useState<JobOrder | null>(null);
    const [selectedWaybillItems, setSelectedWaybillItems] = useState<Record<string, boolean>>({});
    const [waybillRecipientType, setWaybillRecipientType] = useState<'Customer' | 'Partner'>('Customer');
    const [waybillPartnerName, setWaybillPartnerName] = useState('');
    const [waybillPartnerAddress, setWaybillPartnerAddress] = useState('');
    const [waybillRemark, setWaybillRemark] = useState('');

    const [date, setDate] = useState<DateRange | undefined>({
      from: startOfMonth(new Date()),
      to: endOfMonth(new Date()),
    });

    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState('');
    const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
    const [selectedJobOrderIds, setSelectedJobOrderIds] = useState(new Set<string>());
    const [searchQuery, setSearchQuery] = useState('');
    
    const [isReturnDialogOpen, setIsReturnDialogOpen] = useState(false);
    const [itemToReturn, setItemToReturn] = useState<JobOrderItem | null>(null);
    const [returnWaybillFile, setReturnWaybillFile] = useState<File | null>(null);
    const [isProcessingReturn, setIsProcessingReturn] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    
    const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<Partial<Task> | null>(null);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
    const [dueTime, setDueTime] = useState("17:00");
    const [selectedJobForTask, setSelectedJobForTask] = useState<JobOrder | null>(null);


    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    const [isExporting, setIsExporting] = useState(false);
    
    const canUpdateUsageUnlimitedly = useMemo(() => {
        if (!loggedInUser) return false;
        const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
        return privilegedRoles.includes(loggedInUser.department);
    }, [loggedInUser]);
    
    const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

    const jobOrderRequests = useMemo(() => {
        if (!selectedJobOrder) return [];
        return requests.filter(r => r.jobOrderId === selectedJobOrder.id).map(req => {
            const usedCost = req.items.reduce((acc, item) => {
                const quantityToUse = item.utilizedQuantity !== undefined ? item.utilizedQuantity : 0;
                return acc + (item.price * quantityToUse);
            }, 0);

            return {
                ...req,
                requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
                usedCost: usedCost,
            };
        });
    }, [selectedJobOrder, requests, users]);
    
    const allPublicDocuments = useMemo(() => {
        if (!selectedJobOrder) return [];
        
        const normalizeDoc = (doc: string | DocumentReference): DocumentReference => 
            typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;

        const jobDocuments = (selectedJobOrder.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: 'Direct', jobOrderId: selectedJobOrder.id }));
        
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
          const total = (editingJobOrder.items || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
          if (!editingJobOrder.finalCost || editingJobOrder.finalCost < total) {
              setEditingJobOrder(prev => ({...prev, finalCost: total}));
          }
        }
    }, [editingJobOrder?.items]);


    const sortedJobOrders = useMemo(() => {
        return [...jobOrders]
            .filter(jo => {
                const lowercasedQuery = searchQuery.toLowerCase();
                const matchesSearch = searchQuery 
                    ? jo.jobOrderNumber.toLowerCase().includes(lowercasedQuery) || jo.customerName.toLowerCase().includes(lowercasedQuery)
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
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [jobOrders, date, searchQuery]);

    const jobComplaints = useMemo(() => {
        if (!selectedJobOrder) return [];
        return complaints.filter(c => c.jobOrderId === selectedJobOrder.id)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [selectedJobOrder, complaints]);

    const associatedCost = useMemo(() => {
        if (!selectedJobOrder) return 0;
        return jobOrderRequests.reduce((acc, req) => acc + req.usedCost, 0);
    }, [selectedJobOrder, jobOrderRequests]);
    
    const finalBilledCost = useMemo(() => {
        if (!selectedJobOrder) return 0;
        return selectedJobOrder.finalCost || selectedJobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
    }, [selectedJobOrder]);
    
    const totalPaid = useMemo(() => {
        if (!selectedJobOrder?.payments) return 0;
        return selectedJobOrder.payments.reduce((acc, p) => acc + p.amount, 0);
    }, [selectedJobOrder]);

    const balanceDue = useMemo(() => {
        return finalBilledCost - totalPaid;
    }, [finalBilledCost, totalPaid]);

    const lastMovement = useMemo(() => {
        if (!selectedJobOrder?.movements || selectedJobOrder.movements.length === 0) return null;
        return selectedJobOrder.movements[selectedJobOrder.movements.length - 1];
    }, [selectedJobOrder?.movements]);

    const fetchDocumentUrls = useCallback(async (documents: {path: string}[]) => {
        if (!documents || !loggedInUser?.businessId) return;
        
        const newUrls: Record<string, string> = {};
        const urlsToFetch = documents.filter(doc => !documentUrls[doc.path]);

        if (urlsToFetch.length === 0) return;

        await Promise.all(urlsToFetch.map(async (doc) => {
            try {
                const url = await getPublicUrl(loggedInUser.businessId!, doc.path);
                newUrls[doc.path] = url;
            } catch (e) {
                console.error("Could not get document URL", e);
                newUrls[doc.path] = ''; // Prevent re-fetching on error
            }
        }));

        if(Object.keys(newUrls).length > 0) {
            setDocumentUrls(prev => ({ ...prev, ...newUrls }));
        }

    }, [loggedInUser?.businessId, documentUrls]);
    
    useEffect(() => {
        fetchDocumentUrls(allPublicDocuments);
    }, [allPublicDocuments, fetchDocumentUrls]);


    const handleSelectJobOrder = async (jobOrder: JobOrder) => {
        setSelectedJobOrder(jobOrder);
    };

    const generateNewJobNumber = useCallback((targetCustomerName?: string, targetDate?: string) => {
        const date = targetDate ? new Date(targetDate) : new Date();
        const mm = format(date, 'MM');
        const yy = format(date, 'yy');
        
        const ourInitials = businessProfile?.name 
            ? businessProfile.name.split(/\s+/).filter(Boolean).map(word => word[0]).join('').toUpperCase().substring(0, 3)
            : 'BUS';
            
        const customerToUse = targetCustomerName !== undefined ? targetCustomerName : (editingJobOrder?.customerName || '');
        const custInitials = customerToUse
            ? (customerToUse.split(/\s+/).length > 1 
                ? customerToUse.split(/\s+/).map(w => w[0]).join('').toUpperCase().substring(0, 6)
                : customerToUse.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 6))
            : 'CUST';

        const allSerials = jobOrders
            .map(jo => {
                const parts = jo.jobOrderNumber.split('-');
                const lastPart = parts[parts.length - 1];
                return parseInt(lastPart, 10);
            })
            .filter(num => !isNaN(num));

        const maxNumber = allSerials.length > 0 ? Math.max(...allSerials) : 0;
        const sn = (maxNumber + 1).toString().padStart(3, '0');

        return `${ourInitials}-${custInitials}-${mm}-${yy}-${sn}`;
    }, [businessProfile?.name, editingJobOrder?.customerName, jobOrders]);

    const handleGenerateJobNumber = useCallback(() => {
        setEditingJobOrder(prev => ({...prev, jobOrderNumber: generateNewJobNumber()}));
    }, [generateNewJobNumber]);

    const handleOpenJobOrderDialog = (job: Partial<JobOrder> | null) => {
        const jobIsDirect = job?.items?.length === 1 && job.finalCost && job.items[0].price === job.finalCost;
        setIsDirectAmount(jobIsDirect || false);
        setEditingJobOrder(job ? { ...job } : { ...EMPTY_JOB_ORDER, jobOrderNumber: generateNewJobNumber() });
        setIsJobOrderDialogOpen(true);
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

        if (isDirectAmount) {
            finalCost = editingJobOrder.finalCost || 0;
            finalItems = [{
                id: finalItems[0]?.id || uid(), // reuse id if editing
                serialNumber: '1',
                description: editingJobOrder.description || 'Direct Amount Entry',
                quantity: 1,
                price: finalCost,
                remark: 'Direct Amount Entry',
            }];
        } else {
             finalCost = editingJobOrder.finalCost || finalItems.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
        }
        
        const totalPaid = (editingJobOrder.payments || []).reduce((acc, p) => acc + p.amount, 0);
        let paymentStatus: PaymentStatus = editingJobOrder.paymentStatus || 'Unpaid';
        
        if (finalCost > 0 && totalPaid >= finalCost) {
            paymentStatus = 'Fully Paid';
        } else if (totalPaid > 0) {
            paymentStatus = 'Partially Paid';
        } else {
            paymentStatus = 'Unpaid';
        }

        const jobOrderData: Omit<JobOrder, 'id'> = {
            jobOrderNumber: editingJobOrder.jobOrderNumber || generateNewJobNumber(),
            customerId: editingJobOrder.customerId || '',
            customerName: editingJobOrder.customerName || 'N/A',
            customerAddress: editingJobOrder.customerAddress || null,
            description: editingJobOrder.description || '',
            generalRemark: editingJobOrder.generalRemark || '',
            date: editingJobOrder.date || new Date().toISOString(),
            deadline: editingJobOrder.deadline || new Date().toISOString(),
            type: editingJobOrder.type || 'Order',
            status: editingJobOrder.status || 'Not Started',
            paymentStatus: paymentStatus,
            payments: editingJobOrder.payments || [],
            items: finalItems,
            businessId: loggedInUser.businessId,
            requestDocuments: editingJobOrder.requestDocuments || [],
            finalCost: finalCost,
            movements: editingJobOrder.movements || [],
        };
    
        try {
            if (editingJobOrder.id) {
                const jobOrderId = editingJobOrder.id;
                await updateDoc(doc(db, 'job_orders', jobOrderId), jobOrderData as any);
                const updatedJobOrder = { ...jobOrderData, id: jobOrderId } as JobOrder;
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
        const itemsFromInventory = job.items.filter(item => item.inventoryItemId);

        if (!isSaleOrRental || itemsFromInventory.length === 0) {
            await updateDoc(doc(db, 'job_orders', jobId), { status: newStatus });
            toast({ title: `Job ${newStatus}`, description: "The job status has been updated." });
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
                        const inventoryItem = invDoc.data() as InventoryItem;
                        if (inventoryItem.quantity < item.quantity) { throw new Error(`Not enough stock for "${item.description}". Available: ${inventoryItem.quantity}, Required: ${item.quantity}`); }
                        return { ref: invRef, newQuantity: inventoryItem.quantity - item.quantity };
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
                
                transaction.update(jobRef, { status: newStatus });
            });
            toast({ title: `Job ${newStatus}`, description: "The job status has been updated and inventory deducted." });
        } catch (error: any) {
            toast({ title: `Error Updating Job`, description: error.message, variant: "destructive" });
        }
    };

    const handleMoveToWorkFlow = (jobId: string) => {
        handleJobAction(jobId, 'In Progress');
    };

    const handleConvertToOrder = async (jobOrderId: string) => {
        if (jobOrders.find(jo => jo.id === jobOrderId)?.type === 'Order') return;
        try {
            await updateDoc(doc(db, 'job_orders', jobOrderId), { type: 'Order' });
            setJobOrders(prev => prev.map(jo => jo.id === jobOrderId ? { ...jo, type: 'Order' } : jo));
            if (selectedJobOrder?.id === jobOrderId) {
                setSelectedJobOrder(prev => prev ? { ...prev, type: 'Order' } : null);
            }
            toast({ title: "Converted to Order", description: "This quote is now a confirmed order." });
        } catch (error: any) {
            toast({ title: "Error Converting", description: error.message, variant: "destructive" });
        }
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
            toast({ title: "Error Calling Back Job", description: error.message, variant: "destructive" });
        }
    };

    const handleDeleteJobOrder = async (jobOrder: JobOrder) => {
        if (!loggedInUser?.businessId) return;
        try {
            await deleteDoc(doc(db, 'job_orders', jobOrder.id));
            
            toast({ title: "Job Order Deleted", description: "The job order and all its associated files have been deleted.", variant: "destructive" });
            if (selectedJobOrder?.id === jobOrder.id) {
                setSelectedJobOrder(null);
            }
        } catch (error: any) {
            toast({ title: "Error deleting Job Order", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenItemDialog = (item: JobOrderItem | null) => {
        if (!editingJobOrder) return;
        const serialNumber = ((editingJobOrder.items?.length || 0) + 1).toString();
        const newItem = item ? { ...item } : { ...EMPTY_JOB_ORDER_ITEM, id: uid(), serialNumber };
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

    const handleDeleteItem = (itemId: string) => {
        if (!editingJobOrder) return;
        const newItems = (editingJobOrder.items || []).filter(i => i.id !== itemId);
        setEditingJobOrder(prev => ({...prev, items: newItems}));
        toast({ title: "Item Removed", variant: "destructive" });
    }
    
    const handleExportTemplate = async () => {
        if (!loggedInUser?.businessId) return;
        const headers = ["S/N", "Equipment", "Quantity", "Price"];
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
        
        const jobRef = doc(db, 'job_orders', jobForUpload.id);
        const updatedDocs = [...(jobForUpload.requestDocuments || []), ...uploadedPaths];
        updateDoc(jobRef, { requestDocuments: updatedDocs });
        
        setJobOrders(prev => prev.map(jo => 
            jo.id === jobForUpload.id ? { ...jo, requestDocuments: updatedDocs } : jo
        ));
         if (selectedJobOrder?.id === jobForUpload.id) {
            setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
        }

        toast({ title: 'Uploads Complete!', description: 'Your documents have been added to the job order.'});
        setJobForUpload(null);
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
            toast({ title: "Error Deleting Document", description: error.message, variant: "destructive" });
        }
    };
    
    const navigateToJobOrderFolder = () => {
        if (!selectedJobOrder) return;
        const path = `${selectedJobOrder.customerName}/${selectedJobOrder.jobOrderNumber}`;
        router.push(`/file-manager?path=${encodeURIComponent(path)}`);
    };
    
    const handleOpenRequestDetails = (request: Request) => {
        setSelectedRequest(request);
        setRequestDetailsOpen(true);
    };

    const handleOpenItemUsageDialog = (item: RequestItem) => {
        setEditingRequestItem(item);
        setUtilizedQuantity(item.utilizedQuantity || 0);
        setItemUsageOpen(true);
    };
    
    const handleSaveItemUsage = async () => {
        if (!selectedRequest || !editingRequestItem || !loggedInUser?.businessId) return;
    
        const previousUtilizedQuantity = editingRequestItem.utilizedQuantity || 0;
        const quantityChange = utilizedQuantity - previousUtilizedQuantity;
    
        try {
            await runTransaction(db, async (transaction) => {
                const requestRef = doc(db, 'requests', selectedRequest!.id);
                const requestDoc = await transaction.get(requestRef);
                if (!requestDoc.exists()) {
                    throw new Error("Request document not found!");
                }
    
                const currentRequestData = requestDoc.data() as Request;
    
                const updatedItems = currentRequestData.items.map(item =>
                    item.id === editingRequestItem!.id
                        ? { ...item, utilizedQuantity }
                        : item
                );
    
                transaction.update(requestRef, { items: updatedItems });
    
                if (currentRequestData.status === 'Completed' && quantityChange !== 0) {
                    const q = query(
                        collection(db, "inventory"),
                        where("businessId", "==", loggedInUser.businessId),
                        where("name", "==", editingRequestItem.name),
                        where("price", "==", editingRequestItem.price),
                        limit(1)
                    );
                    const inventorySnapshot = await getDocs(q);
                    
                    if (!inventorySnapshot.empty) {
                        const inventoryDoc = inventorySnapshot.docs[0];
                        const inventoryItem = inventoryDoc.data() as InventoryItem;
                        const newQuantity = (inventoryItem.quantity || 0) - quantityChange;
                        
                        if (newQuantity < 0) {
                             throw new Error(`Not enough "${inventoryItem.name}" in stock to fulfill usage update.`);
                        }

                        transaction.update(inventoryDoc.ref, { quantity: newQuantity });
                    }
                }
                 // Optimistically update local state for immediate feedback
                const updatedRequest = { ...currentRequestData, items: updatedItems };
                setSelectedRequest(updatedRequest);
            });
    
            setItemUsageOpen(false);
            setEditingRequestItem(null);
            toast({ title: "Item usage updated" });
    
        } catch (error: any) {
            toast({ title: "Error updating usage", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenPrintDialog = (type: 'Quote' | 'Invoice' | 'Waybill' | 'Full Report') => {
      if (!selectedJobOrder) return;
      
      setSelectedBankIds(new Set()); // Reset selections when opening
      setSelectedTaxIds(new Set()); // Reset selections when opening
      setHidePricesInQuote(false); // Reset price toggle

      // Calculate default invoice number if it's an invoice
      if (type === 'Invoice') {
          setCustomInvoiceNumber(selectedJobOrder.jobOrderNumber);
      } else {
          setCustomInvoiceNumber('');
      }

      setDocumentToPrint({ jobOrder: selectedJobOrder, type, items: selectedJobOrder.items });
      setIsPrintDialogOpen(true);
    };

    const handleGeneratePdf = async () => {
        if (!printRef.current || !documentToPrint || !loggedInUser?.businessId) return;
      
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            const canvas = await html2canvas(content, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            
            const margin = 12.7; // 0.5 inch
            const usableWidth = pdfWidth - (margin * 2);
            const usableHeight = pdfHeight - (margin * 2);
            
            const imgProps = pdf.getImageProperties(imgData);
            const imgHeight = (imgProps.height * usableWidth) / imgProps.width;
            
            let heightLeft = imgHeight;
            let position = margin;
            let page = 1;

            pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
            
            // Mask margins for professional finish
            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, pdfWidth, margin, 'F');
            pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
            pdf.rect(0, 0, margin, pdfHeight, 'F');
            pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');

            heightLeft -= usableHeight;

            while (heightLeft > 0) {
                position = margin - (page * usableHeight);
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
                
                // Mask margins
                pdf.setFillColor(255, 255, 255);
                pdf.rect(0, 0, pdfWidth, margin, 'F');
                pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
                pdf.rect(0, 0, margin, pdfHeight, 'F');
                pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');
                
                heightLeft -= usableHeight;
                page++;
            }

            const pdfBlob = pdf.output('blob');

            const fileName = `${documentToPrint.type}-${documentToPrint.jobOrder.jobOrderNumber}.pdf`;
            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            
            const url = await getPublicUrl(loggedInUser.businessId, filePath);
            
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');

            if (documentToPrint.type === 'Waybill') {
                const updatedItems = documentToPrint.jobOrder.items.map(jobItem => {
                    if (documentToPrint.items.some(waybillItem => waybillItem.id === jobItem.id)) {
                        return { ...jobItem, waybilled: true };
                    }
                    return jobItem;
                });
                
                const movement: JobMovement = {
                    id: uid(),
                    date: new Date().toISOString(),
                    type: waybillRecipientType,
                    recipientName: documentToPrint.recipientName || documentToPrint.jobOrder.customerName,
                    recipientAddress: documentToPrint.recipientAddress || documentToPrint.jobOrder.customerAddress || 'N/A',
                    details: documentToPrint.remark || (waybillRecipientType === 'Partner' ? `Sent to partner for specialized work.` : `Delivered to customer.`),
                    items: documentToPrint.items.map(i => i.description),
                };

                const updatedMovements = [...(documentToPrint.jobOrder.movements || []), movement];
                
                const updateData: any = { 
                    items: updatedItems, 
                    movements: updatedMovements 
                };
                
                if (waybillRecipientType === 'Customer') {
                    updateData.status = documentToPrint.jobOrder.type === 'Rental' ? 'Rented Out' : 'Completed';
                }

                await updateDoc(doc(db, 'job_orders', documentToPrint.jobOrder.id), updateData);
                setIsWaybillDialogOpen(false);
                setWaybillJobOrder(null);
            }
      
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
            toast({ title: "Excel Downloaded", description: "Your document has been exported to Excel." });
        } catch (error: any) {
            toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingExcel(false);
        }
    };
    
    const handleOpenCostingDialog = () => {
        if (!selectedJobOrder) return;
        setCostingItems(selectedJobOrder.items.map(item => ({ ...item })));
        setTotalCost(selectedJobOrder.finalCost || selectedJobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0));
        setCostingPaymentStatus(selectedJobOrder.paymentStatus);
        setIsCostingDialogOpen(true);
    };

    const handleCostingItemChange = (itemId: string, newPrice: number) => {
        setCostingItems(prevItems =>
            prevItems.map(item =>
                item.id === itemId ? { ...item, price: newPrice } : item
            )
        );
    };

    const handleTotalCostChange = (newTotal: number) => {
        setTotalCost(newTotal);
    };

    const handleSaveCosts = async () => {
        if (!selectedJobOrder) return;
    
        const totalPaid = (selectedJobOrder.payments || []).reduce((acc, p) => acc + p.amount, 0);
        let paymentStatus: PaymentStatus = costingPaymentStatus;
    
        if (totalCost > 0 && totalPaid >= totalCost) {
            paymentStatus = 'Fully Paid';
        } else if (totalPaid > 0) {
            paymentStatus = 'Partially Paid';
        } else {
            paymentStatus = 'Unpaid';
        }
        
        const updatedData = {
            items: costingItems,
            finalCost: totalCost,
            paymentStatus: paymentStatus,
        };

        try {
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), updatedData);
            
            const updatedJobOrder = { ...selectedJobOrder, ...updatedData };
            setSelectedJobOrder(updatedJobOrder);
            setJobOrders(prev => prev.map(jo => jo.id === updatedJobOrder.id ? updatedJobOrder : jo));
            
            toast({ title: "Costs Updated", description: `The final cost for this job has been set to ${currency}${totalCost.toFixed(2)}.` });
            setIsCostingDialogOpen(false);
        } catch (error: any) {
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

    const handleAddPayment = () => {
        if (!editingJobOrder) return;
        const newPayments = [...(editingJobOrder.payments || []), { ...EMPTY_PAYMENT, id: uid() }];
        setEditingJobOrder(prev => ({ ...prev, payments: newPayments }));
    };

    const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
        if (!editingJobOrder) return;
        const updatedPayments = (editingJobOrder.payments || []).map(p => {
            if (p.id === paymentId) {
                return { ...p, [field]: value };
            }
            return p;
        });
        setEditingJobOrder(prev => ({ ...prev, payments: updatedPayments }));
    };

    const handleRemovePayment = (paymentId: string) => {
        if (!editingJobOrder) return;
        const updatedPayments = (editingJobOrder.payments || []).filter(p => p.id !== paymentId);
        setEditingJobOrder(prev => ({ ...prev, payments: updatedPayments }));
    };

    const handleOpenWaybillDialog = (jobOrder: JobOrder) => {
        setWaybillJobOrder(jobOrder);
        setSelectedWaybillItems({}); // Reset selections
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

        const itemsToWaybill = waybillJobOrder.items.filter(item => selectedWaybillItems[item.id]);

        if (itemsToWaybill.length === 0) {
            toast({ title: "No Items Selected", description: "Please select at least one item to generate a waybill.", variant: "destructive" });
            return;
        }

        if (waybillRecipientType === 'Partner' && (!waybillPartnerName || !waybillPartnerAddress)) {
            toast({ title: "Partner Details Required", description: "Please enter the partner's name and address.", variant: "destructive" });
            return;
        }

        setDocumentToPrint({
            jobOrder: waybillJobOrder,
            type: 'Waybill',
            items: itemsToWaybill,
            recipientName: waybillRecipientType === 'Partner' ? waybillPartnerName : waybillJobOrder.customerName,
            recipientAddress: waybillRecipientType === 'Partner' ? waybillPartnerAddress : (waybillJobOrder.customerAddress || 'N/A'),
            remark: waybillRemark,
        });
        setIsPrintDialogOpen(true);
    };

    const handleSelectCustomer = (customerId: string) => {
        const customer = customers.find(c => c.id === customerId);
        if (customer) {
            setEditingJobOrder(prev => {
                if (!prev) return null;
                let updatedJobNumber = prev.jobOrderNumber;
                if (!prev.id) {
                    updatedJobNumber = generateNewJobNumber(customer.name, prev.date);
                }
                return { 
                    ...prev, 
                    customerId: customer.id, 
                    customerName: customer.name, 
                    customerAddress: customer.address || null,
                    jobOrderNumber: updatedJobNumber 
                };
            });
        }
    };
    
    const handleToggleCustomer = (customerId: string) => {
        setEditingJobOrder(prev => {
            if (!prev) return null;
    
            const currentIds = (prev.customerId?.split(',') || []).filter(Boolean);
            const currentNames = (prev.customerName?.split(', ') || []).filter(Boolean);
    
            const customer = customers.find(c => c.id === customerId);
            if (!customer) return prev;
    
            const isSelected = currentIds.includes(customerId);
    
            const newIds = isSelected
                ? currentIds.filter(id => id !== customerId)
                : [...currentIds, customerId]; 

            const newNames = isSelected
                ? currentNames.filter(name => name !== customer.name)
                : [...currentNames, customer.name];
            
            const updatedCustomerName = newNames.join(', ');
            
            let updatedJobNumber = prev.jobOrderNumber;
            if (!prev.id) {
                updatedJobNumber = generateNewJobNumber(updatedCustomerName, prev.date);
            }
    
            return {
                ...prev,
                customerId: newIds.join(','),
                customerName: updatedCustomerName,
                customerAddress: isSelected ? prev.customerAddress : (customer.address || null),
                jobOrderNumber: updatedJobNumber,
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

        if (!name) {
            toast({ title: "Name is required", variant: "destructive" });
            return;
        }
        try {
            await addCustomer({ name, email, phone, address });
            toast({ title: "Customer Created", description: `"${name}" has been added to your client base.` });
            
            setIsNewCustomerDialogOpen(false);
            setCustomerPopoverOpen(false);
            
        } catch (error: any) {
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
            toast({ title: "Error during bulk delete", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenReturnDialog = (item: JobOrderItem) => {
        setItemToReturn(item);
        setReturnWaybillFile(null);
        setUploadProgress(0);
        setIsReturnDialogOpen(true);
    };

    const handleConfirmReturn = async () => {
        if (!selectedJobOrder || !itemToReturn || !returnWaybillFile || !loggedInUser?.businessId) {
            toast({ title: 'Return Waybill Required', description: 'Please upload the customer\'s return waybill.', variant: 'destructive' });
            return;
        }

        setIsProcessingReturn(true);
        setUploadProgress(0);
        try {
            const folderPath = `${selectedJobOrder.customerName}/${selectedJobOrder.jobOrderNumber}/returns`;
            const newFileName = `${Date.now()}-${returnWaybillFile.name}`;
            const renamedFile = new File([returnWaybillFile], newFileName, { type: returnWaybillFile.type });
            const filePath = `${folderPath}/${newFileName}`;
            
            await uploadFile(loggedInUser.businessId!, folderPath, renamedFile, setUploadProgress);

            await runTransaction(db, async (transaction) => {
                const jobRef = doc(db, 'job_orders', selectedJobOrder.id);
                const jobDocPromise = transaction.get(jobRef);
                
                let invRef;
                let invDocPromise;
                if (itemToReturn.inventoryItemId) {
                    invRef = doc(db, 'inventory', itemToReturn.inventoryItemId);
                    invDocPromise = transaction.get(invRef);
                }
    
                const [jobDoc, invDoc] = await Promise.all([jobDocPromise, invDocPromise]);
    
                if (!jobDoc.exists()) {
                    throw new Error("Job order not found.");
                }
    
                const jobData = jobDoc.data() as JobOrder;
                const updatedItems = jobData.items.map(item => 
                    item.id === itemToReturn.id 
                    ? { ...item, returned: true, returnDocumentPath: filePath } 
                    : item
                );
                transaction.update(jobRef, { items: updatedItems });
    
                if (itemToReturn.inventoryItemId && invRef && invDoc?.exists()) {
                    const newQuantity = (invDoc.data().quantity || 0) + itemToReturn.quantity;
                    transaction.update(invRef, { quantity: newQuantity });
                }
            });
    
            toast({ title: 'Item Returned', description: `${itemToReturn.description} has been marked as returned and inventory updated.` });
            setIsReturnDialogOpen(false);
            setItemToReturn(null);
        } catch (error: any) {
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
            const updatedItem: JobOrderItem = {
                ...editingItem,
                description: invItem.name,
                price: invItem.price,
                inventoryItemId: invItem.id,
            };
            setEditingItem(updatedItem);
            setInventoryPopoverOpen(false);
        }
    };

    const handleExport = async () => {
        if (!loggedInUser?.businessId) {
            toast({ title: "Error", description: "Could not identify business to save the export.", variant: "destructive" });
            return;
        }
        setIsExporting(true);

        const dataToExport = sortedJobOrders.map(jo => ({
            "Date": format(new Date(jo.date), 'yyyy-MM-dd'),
            "Job Number": jo.jobOrderNumber,
            "Customer": jo.customerName,
            "Type": jo.type,
            "Status": jo.status,
        }));

        const csv = Papa.unparse(dataToExport);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const fileName = `job_orders_export_${new Date().toISOString().split('T')[0]}.csv`;
        const filePath = `generated_documents/${fileName}`;

        try {
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, filePath);

            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');

        } catch (error: any) {
            toast({ title: "Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    }
    
    const handleOpenTaskDialog = (job: JobOrder) => {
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
            toast({ title: "Error Saving Task", description: error.message, variant: "destructive" });
        }
    };

    const selectedBankAccounts = useMemo(() => {
        if (!businessProfile?.bankAccounts) return [];
        return businessProfile.bankAccounts.filter(acc => selectedBankIds.has(acc.id));
    }, [businessProfile?.bankAccounts, selectedBankIds]);

    const selectedTaxesList = useMemo(() => {
        return taxes.filter(tax => selectedTaxIds.has(tax.id));
    }, [taxes, selectedTaxIds]);


    return (
        <div className="space-y-8">
            <PageHeader title="Job Orders" description="Create, manage, and track all customer job orders." />
            <ResizablePanelGroup
                direction="horizontal"
                className="h-full max-h-[calc(100vh-theme(spacing.32))] w-full rounded-lg border"
            >
                <ResizablePanel defaultSize={30} minSize={25}>
                    <div className="flex h-full flex-col">
                        <CardHeader className="flex flex-col sm:flex-row items-start justify-between gap-4">
                            <div className="flex-1">
                                <CardTitle>Job Orders & Quotes</CardTitle>
                                <CardDescription>All jobs for your company.</CardDescription>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                                <Button size="sm" onClick={() => handleOpenJobOrderDialog(null)} className="shrink-0 w-full"><PlusCircle className="mr-2 h-4 w-4" /> New Job</Button>
                                <Button onClick={handleExport} variant="outline" size="sm" className="w-full" disabled={isExporting}>
                                    {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4" />} Export
                                </Button>
                                {canBulkDelete && selectedJobOrderIds.size > 0 && (
                                    <Button onClick={handleBulkDelete} variant="destructive" size="sm" className="w-full">
                                        <Trash2 className="mr-2 h-4 w-4" /> Delete ({selectedJobOrderIds.size})
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <div className="px-6 pb-4 space-y-4">
                            <Popover>
                                <PopoverTrigger asChild>
                                <Button
                                    id="date"
                                    variant={"outline"}
                                    className={cn(
                                        "w-full justify-start text-left font-normal",
                                        !date && "text-muted-foreground"
                                    )}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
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
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={date?.from}
                                    selected={date}
                                    onSelect={setDate}
                                    numberOfMonths={2}
                                />
                                </PopoverContent>
                            </Popover>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search by Job # or Customer..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                        </div>
                        <CardContent className="flex-1 overflow-auto p-0">
                            <ScrollArea className="h-full">
                                <div className="divide-y">
                                    {sortedJobOrders.map(job => (
                                        <div key={job.id} className={`flex items-center gap-2 p-2 pr-4 hover:bg-accent/50 ${selectedJobOrder?.id === job.id ? 'bg-accent/80' : ''}`}>
                                            {canBulkDelete && (
                                                <Checkbox
                                                    checked={selectedJobOrderIds.has(job.id)}
                                                    onCheckedChange={(checked) => handleJobSelectionChange(job.id, !!checked)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    aria-label={`Select job order ${job.jobOrderNumber}`}
                                                    className="ml-2"
                                                />
                                            )}
                                            <button onClick={() => handleSelectJobOrder(job)} className="flex-1 text-left p-2 rounded-md">
                                                <div className="flex justify-between items-start">
                                                    <div className="font-semibold truncate">{job.customerName}</div>
                                                    <div className="text-xs text-muted-foreground whitespace-nowrap">{format(new Date(job.date), 'MMM d, yyyy')}</div>
                                                </div>
                                                <div className="flex justify-between items-center mt-1">
                                                    <div className="text-sm text-muted-foreground">#{job.jobOrderNumber}</div>
                                                    <div className="flex items-center gap-2">
                                                        <JobTypeBadge type={job.type || 'Order'} />
                                                        <PaymentStatusBadge status={job.paymentStatus} />
                                                        <JobStatusBadge job={job} />
                                                    </div>
                                                </div>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </div>
                </ResizablePanel>
                <ResizableHandle withHandle />
                <ResizablePanel defaultSize={70}>
                    <div className="h-full overflow-y-auto">
                        {selectedJobOrder ? (
                            <Card className="h-full flex flex-col rounded-none border-0 border-l">
                                <CardHeader>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <CardTitle className="text-2xl">{selectedJobOrder.type} #{selectedJobOrder.jobOrderNumber}</CardTitle>
                                            <CardDescription>For {selectedJobOrder.customerName} on {format(new Date(selectedJobOrder.date), 'MMMM dd, yyyy')}</CardDescription>
                                            {selectedJobOrder.deadline && <CardDescription>Deadline: {format(new Date(selectedJobOrder.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNow(new Date(selectedJobOrder.deadline), { addSuffix: true })})</CardDescription>}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <JobStatusBadge job={selectedJobOrder} />
                                            <PaymentStatusBadge status={selectedJobOrder.paymentStatus} />
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon"><MoreHorizontal /></Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent>
                                                    <DropdownMenuItem onSelect={() => handleOpenJobOrderDialog(selectedJobOrder)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Edit Details
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleConvertToOrder(selectedJobOrder.id)} disabled={selectedJobOrder.type === 'Order' || selectedJobOrder.type === 'Rental'}>
                                                        <CheckCircle className="mr-2 h-4 w-4" /> Convert to Order
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleJobAction(selectedJobOrder.id, 'In Progress')} disabled={selectedJobOrder.status !== 'Not Started' || selectedJobOrder.type === 'Quote'}>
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
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Quote')}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Quote
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Invoice')} disabled={!canGenerateInvoice(selectedJobOrder)}>
                                                        <Printer className="mr-2 h-4 w-4" /> Generate Invoice
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenWaybillDialog(selectedJobOrder)} disabled={selectedJobOrder.type === 'Quote'}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Waybill
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Full Report')}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Full Report
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteJobOrder(selectedJobOrder)}>
                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 py-4 px-2">
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={selectedJobOrder.type === 'Quote' ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">1</Badge>
                                            <span className="text-[10px] font-semibold">QUOTE</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={selectedJobOrder.type === 'Order' && selectedJobOrder.status === 'Not Started' ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">2</Badge>
                                            <span className="text-[10px] font-semibold">ORDER</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={selectedJobOrder.status === 'In Progress' ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">3</Badge>
                                            <span className="text-[10px] font-semibold">WORKFLOW</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={selectedJobOrder.movements && selectedJobOrder.movements.length > 0 ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">4</Badge>
                                            <span className="text-[10px] font-semibold">MOVE</span>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex-1 overflow-auto">
                                    <h3 className="text-lg font-semibold mb-4">Items</h3>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-16">S/N</TableHead>
                                                <TableHead>Equipment Description</TableHead>
                                                <TableHead className="text-center w-20">Qty</TableHead>
                                                <TableHead className="w-48">Remark</TableHead>
                                                <TableHead className="text-right w-32">Unit Price</TableHead>
                                                <TableHead className="text-right w-32">Total</TableHead>
                                                {selectedJobOrder.type === 'Rental' && <TableHead className="text-right w-32">Actions</TableHead>}
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {selectedJobOrder.items.length > 0 ? selectedJobOrder.items.map(item => (
                                                <TableRow key={item.id}>
                                                    <TableCell>{item.serialNumber}</TableCell>
                                                    <TableCell className="font-medium">{item.description}</TableCell>
                                                    <TableCell className="text-center">{item.quantity}</TableCell>
                                                    <TableCell>
                                                        <Textarea
                                                            value={item.remark}
                                                            onChange={(e) => handleRemarkChange(item.id, e.target.value)}
                                                            className="w-full min-h-[40px] text-xs"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-right font-mono">{currency}{(item.price || 0).toFixed(2)}</TableCell>
                                                    <TableCell className="text-right font-mono">{currency}{((item.price || 0) * item.quantity).toFixed(2)}</TableCell>
                                                    {selectedJobOrder.type === 'Rental' && (
                                                        <TableCell className="text-right">
                                                            {item.returned ? (
                                                                <Badge variant="default">Returned</Badge>
                                                            ) : (
                                                                <Button size="sm" variant="outline" onClick={() => handleOpenReturnDialog(item)}>
                                                                    <Undo2 className="mr-2 h-4 w-4" /> Mark Return
                                                                </Button>
                                                            )}
                                                        </TableCell>
                                                    )}
                                                </TableRow>
                                            )) : (
                                                <TableRow><TableCell colSpan={selectedJobOrder.type === 'Rental' ? 7 : 6} className="h-24 text-center">No items added to this job order.</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                        <TableFooter>
                                            <TableRow>
                                                <TableCell colSpan={selectedJobOrder.type === 'Rental' ? 6 : 5} className="text-right font-bold">Grand Total</TableCell>
                                                <TableCell className="text-right font-bold font-mono">{currency}{finalBilledCost.toFixed(2)}</TableCell>
                                            </TableRow>
                                        </TableFooter>
                                    </Table>
                                    
                                    {selectedJobOrder.generalRemark && (
                                        <div className="my-6">
                                            <h3 className="text-lg font-semibold mb-2">General Remark</h3>
                                            <p className="text-sm text-muted-foreground whitespace-pre-wrap p-4 border rounded-md bg-muted/50">{selectedJobOrder.generalRemark}</p>
                                        </div>
                                    )}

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
                                        <div>
                                            <h3 className="text-lg font-semibold mb-4">Associated Requests</h3>
                                            <div className="space-y-2">
                                                {jobOrderRequests.length > 0 ? (
                                                    jobOrderRequests.map(req => (
                                                        <button key={req.id} onClick={() => handleOpenRequestDetails(req)} className="w-full text-left p-2 border rounded-md text-sm hover:bg-accent/50 transition-colors">
                                                            <div className="flex items-center gap-2">
                                                                <FileText className="h-4 w-4 text-muted-foreground" />
                                                                <span>Request from {req.requesterName}</span>
                                                            </div>
                                                            <p className="text-xs text-muted-foreground mt-1 pl-6">{format(new Date(req.date), 'MMM d, yyyy')} - {req.description || "No description."}</p>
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

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-lg font-semibold mb-2">All Documents</h3>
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
                                                                <div className="flex items-center flex-shrink-0">
                                                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleToggleDocumentPrivacy(docPath)}>
                                                                        {isPrivate ? <Eye className="h-4 w-4"/> : <EyeOff className="h-4 w-4" />}
                                                                    </Button>
                                                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDeleteDocument(docPath)}>
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                    {documentUrls[docPath] ? (
                                                                        <Button variant="ghost" size="sm" asChild>
                                                                            <a href={documentUrls[docPath]} target="_blank" rel="noopener noreferrer"><LinkIcon className="mr-2 h-4 w-4" /> View</a>
                                                                        </Button>
                                                                    ) : <Loader2 className="h-4 w-4 animate-spin"/>}
                                                                </div>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            ) : <p className="text-sm text-muted-foreground">No documents uploaded for this job.</p> }
                                        </div>
                                        <div>
                                            <h3 className="text-lg font-semibold mb-2">Cost & Payment Summary</h3>
                                            <div className="p-4 border rounded-md space-y-3">
                                                <div className="flex justify-between items-center text-sm text-muted-foreground">
                                                    <span>Total Associated Cost (Internal)</span>
                                                    <span>{currency}{associatedCost.toFixed(2)}</span>
                                                </div>

                                                {(selectedJobOrder.payments || []).length > 0 && (
                                                    <>
                                                    <Separator/>
                                                    <div className="space-y-1 text-sm">
                                                        {(selectedJobOrder.payments || []).map(p => (
                                                            <div key={p.id} className="flex justify-between text-muted-foreground">
                                                                <span>Payment on {format(new Date(p.date), 'MMM d, yyyy')} ({p.method})</span>
                                                                <span>({currency}{formatNumber(p.amount)})</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                    </>
                                                )}

                                                <Separator/>
                                                <div className="flex justify-between items-center font-semibold">
                                                    <span>Total Paid</span>
                                                    <span>{currency}{totalPaid.toFixed(2)}</span>
                                                </div>
                                                <div className="flex justify-between items-center font-bold text-lg pt-1">
                                                    <span>Final Billed Cost</span>
                                                    <span>{currency}{finalBilledCost.toFixed(2)}</span>
                                                </div>
                                                <div className={`flex justify-between items-center font-bold text-lg pt-1 ${balanceDue > 0 ? 'text-destructive' : ''}`}>
                                                    <span>Balance Due</span>
                                                    <span>{currency}{balanceDue.toFixed(2)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="flex h-full items-center justify-center text-muted-foreground p-8 text-center">
                                <p>Select a job order to view its details or create a new one.</p>
                            </div>
                        )}
                    </div>
                </ResizablePanel>
            </ResizablePanelGroup>

            <Dialog open={isJobOrderDialogOpen} onOpenChange={setIsJobOrderDialogOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>{editingJobOrder?.id ? "Edit Job Order" : "Create New Job Order"}</DialogTitle>
                    </DialogHeader>
                    {editingJobOrder && (
                        <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                            <div className="space-y-4">
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="job-type" className="text-right">Job Type</Label>
                                    <Select
                                        value={editingJobOrder.type}
                                        onValueChange={(value: 'Quote' | 'Order' | 'Rental') =>
                                            setEditingJobOrder((prev) => ({ ...prev, type: value }))
                                        }
                                    >
                                        <SelectTrigger id="job-type" className="col-span-3">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Order">Order</SelectItem>
                                            <SelectItem value="Quote">Quote</SelectItem>
                                            <SelectItem value="Rental">Rental</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="job-number" className="text-right">Job #</Label>
                                    <div className="col-span-3 flex items-center gap-2">
                                        <Input id="job-number" value={editingJobOrder?.jobOrderNumber || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, jobOrderNumber: e.target.value}))} />
                                        <Button type="button" variant="outline" size="icon" onClick={handleGenerateJobNumber}><RefreshCw className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="customer-name" className="text-right">Customer</Label>
                                    <div className="col-span-3">
                                        <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className="w-full justify-between"
                                                >
                                                    <span className="truncate">
                                                        {editingJobOrder.customerName || "Select or create customer..."}
                                                    </span>
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                                    <CommandInput 
                                                        placeholder="Search or type to create..." 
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
                                                                const isSelected = (editingJobOrder.customerId?.split(',') || []).includes(c.id);
                                                                return (
                                                                <CommandItem
                                                                    key={c.id}
                                                                    value={c.name}
                                                                    onSelect={() => handleToggleCustomer(c.id)}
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
                                    </div>
                                </div>
                                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                    <Label htmlFor="customer-address" className="text-right pt-2">Cust. Address</Label>
                                    <Textarea id="customer-address" value={editingJobOrder?.customerAddress || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, customerAddress: e.target.value}))} className="col-span-3" placeholder="Customer address for billing/delivery..." />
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
                                    <Input id="date" type="date" value={format(new Date(editingJobOrder?.date || new Date()), 'yyyy-MM-dd')} onChange={(e) => setEditingJobOrder(prev => ({...prev, date: new Date(e.target.value).toISOString()}))} className="col-span-3" />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="deadline" className="text-right">Deadline</Label>
                                    <Input id="deadline" type="date" value={format(new Date(editingJobOrder?.deadline || new Date()), 'yyyy-MM-dd')} onChange={(e) => setEditingJobOrder(prev => ({...prev, deadline: new Date(e.target.value).toISOString()}))} className="col-span-3" />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="payment-status" className="text-right">Payment Status</Label>
                                    <Select
                                        value={editingJobOrder.paymentStatus}
                                        onValueChange={(value: PaymentStatus) =>
                                            setEditingJobOrder((prev) => ({ ...prev, paymentStatus: value }))
                                        }
                                    >
                                        <SelectTrigger id="payment-status" className="col-span-3">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Unpaid">Unpaid</SelectItem>
                                            <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                                            <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                
                                <Separator />
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <Label>Payment History</Label>
                                        <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                                            <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                                        </Button>
                                    </div>
                                    <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                                        {(editingJobOrder.payments || []).length > 0 ? (
                                            (editingJobOrder.payments || []).map(p => (
                                                <div key={p.id} className="flex items-center gap-2">
                                                    <Input type="date" value={format(new Date(p.date), 'yyyy-MM-dd')} onChange={(e) => handlePaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                                    <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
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
                            </div>

                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label>Items</Label>
                                    <div className="flex items-center gap-2">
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
                                        <Label htmlFor="direct-amount-job">Total Billed Cost</Label>
                                        <Input
                                            id="direct-amount-job"
                                            type="number"
                                            step="0.01"
                                            placeholder="Enter total job cost"
                                            value={editingJobOrder.finalCost || ''}
                                            onChange={(e) => setEditingJobOrder(prev => ({...prev, finalCost: parseFloat(e.target.value) || 0}))}
                                        />
                                    </div>
                                ) : (
                                    <>
                                        <div className="rounded-md border min-h-[200px] overflow-auto">
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead>S/N</TableHead>
                                                        <TableHead>Description</TableHead>
                                                        <TableHead>Qty</TableHead>
                                                        <TableHead className="text-right">Actions</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {(editingJobOrder.items || []).length > 0 ? (
                                                        (editingJobOrder.items || []).map(item => (
                                                            <TableRow key={item.id}>
                                                                <TableCell>{item.serialNumber}</TableCell>
                                                                <TableCell className="text-xs">{item.description}</TableCell>
                                                                <TableCell>{item.quantity}</TableCell>
                                                                <TableCell className="text-right">
                                                                    <Button variant="ghost" size="icon" type="button" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4" /></Button>
                                                                    <Button variant="ghost" size="icon" type="button" onClick={() => handleDeleteItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                                </TableCell>
                                                            </TableRow>
                                                        ))
                                                    ) : (
                                                        <TableRow>
                                                            <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">No items added yet.</TableCell>
                                                        </TableRow>
                                                    )}
                                                </TableBody>
                                            </Table>
                                        </div>
                                        <div className="flex justify-end font-bold text-lg pr-2">Total: {currency}{(editingJobOrder.items || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0).toFixed(2)}</div>
                                    </>
                                )}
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
                <DialogContent>
                    <DialogHeader>
                        <div className="flex justify-between items-center">
                            <DialogTitle>{editingItem && editingJobOrder?.items?.some(i => i.id === editingItem.id) ? "Edit Item" : "Add New Item"}</DialogTitle>
                             <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleExportTemplate}><Download className="mr-2 h-4 w-4" /> Template</Button>
                                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Import className="mr-2 h-4 w-4" /> Import</Button>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                            </div>
                        </div>
                    </DialogHeader>
                    {editingItem && (
                    <div className="grid gap-4 py-4">
                        <div className="flex items-center space-x-2">
                          <input type="radio" id="from-inventory-job" name="item-source-job" checked={!isManualItem} onChange={() => handleSetManualItem(false)} />
                          <Label htmlFor="from-inventory-job">Select from Inventory</Label>
                          <input type="radio" id="manual-job" name="item-source-job" checked={isManualItem} onChange={() => handleSetManualItem(true)} />
                          <Label htmlFor="manual-job">Add Manually</Label>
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
                          </div>
                      ) : (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="item-sn">S/N</Label>
                                <Input id="item-sn" value={editingItem?.serialNumber || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, serialNumber: e.target.value} : null)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="item-desc">Equipment Description</Label>
                                <Textarea id="item-desc" value={editingItem?.description || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, description: e.target.value} : null)} required />
                            </div>
                        </>
                      )}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="item-qty">Quantity</Label>
                                <Input id="item-qty" type="number" value={editingItem?.quantity || 1} onChange={(e) => setEditingItem(prev => prev ? {...prev, quantity: parseInt(e.target.value)} : null)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="item-price">Price</Label>
                                <Input id="item-price" type="number" step="0.01" value={editingItem?.price || 0} onChange={(e) => setEditingItem(prev => prev ? {...prev, price: parseFloat(e.target.value)} : null)} disabled={!isManualItem} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="item-remark">Remark</Label>
                            <Textarea id="item-remark" value={editingItem?.remark || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, remark: e.target.value} : null)} />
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
                jobOrder={jobForUpload}
                onUploadComplete={handleUploadComplete}
            />
            
             <Dialog open={requestDetailsOpen} onOpenChange={setRequestDetailsOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Request Details</DialogTitle>
                        <DialogDescription>
                            From {selectedRequest?.requesterName} on {selectedRequest ? format(new Date(selectedRequest.date), 'MMM d, yyyy') : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <p className="text-sm text-muted-foreground mb-4">{selectedRequest?.description || "No description provided."}</p>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Item</TableHead>
                                    <TableHead className="text-right">Requested Qty</TableHead>
                                    <TableHead className="text-center">Usage</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {selectedRequest?.items.map(item => {
                                     const canUpdate = canUpdateUsageUnlimitedly || item.utilizedQuantity === undefined;
                                     return (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-medium">{item.name}</TableCell>
                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                            <TableCell className="text-center">
                                                {item.utilizedQuantity !== undefined ? `${item.utilizedQuantity} of ${item.quantity}` : `_ of ${item.quantity}`}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="outline" size="sm" onClick={() => handleOpenItemUsageDialog(item)} disabled={!canUpdate}>
                                                    <Edit2 className="mr-2 h-3 w-3"/> Update Usage
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </DialogContent>
            </Dialog>
            
            <Dialog open={itemUsageOpen} onOpenChange={setItemUsageOpen}>
                <DialogContent className="sm:max-w-xs">
                    <DialogHeader>
                        <DialogTitle>Update Item Usage</DialogTitle>
                        <DialogDescription>How many units of "{editingRequestItem?.name}" were used?</DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="utilized-quantity">Utilized Quantity</Label>
                        <Input
                            id="utilized-quantity"
                            type="number"
                            value={utilizedQuantity}
                            onChange={(e) => setUtilizedQuantity(Number(e.target.value))}
                            max={editingRequestItem?.quantity}
                            min={0}
                        />
                         <p className="text-xs text-muted-foreground mt-2">Requested: {editingRequestItem?.quantity}</p>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setItemUsageOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveItemUsage}>Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle>Print Preview: {documentToPrint?.type}</DialogTitle>
                        <DialogDescription>Review the document before printing or downloading.</DialogDescription>
                    </DialogHeader>
                    
                    <div className="flex flex-col gap-4 py-2 border-b pb-4">
                        {documentToPrint?.type === 'Invoice' && (
                            <div className="flex items-center gap-4">
                                <Label htmlFor="edit-invoice-number" className="whitespace-nowrap font-semibold">Invoice Number:</Label>
                                <Input 
                                    id="edit-invoice-number"
                                    value={customInvoiceNumber}
                                    onChange={(e) => setCustomInvoiceNumber(e.target.value)}
                                    className="max-w-xs font-mono"
                                />
                            </div>
                        )}

                        {documentToPrint?.type === 'Quote' && (
                            <div className="flex items-center space-x-2">
                                <Switch 
                                    id="hide-prices-toggle" 
                                    checked={hidePricesInQuote} 
                                    onCheckedChange={setHidePricesInQuote} 
                                />
                                <Label htmlFor="hide-prices-toggle" className="font-semibold">Hide Unit and Total Prices (Show only Quantity)</Label>
                            </div>
                        )}

                        {(documentToPrint?.type === 'Invoice' || documentToPrint?.type === 'Full Report') && taxes.length > 0 && (
                            <div className="space-y-2">
                                <Label className="font-semibold">Select Tax(es) to apply:</Label>
                                <div className="flex flex-wrap gap-4">
                                    {taxes.map(tax => (
                                        <div key={tax.id} className="flex items-center space-x-2">
                                            <Checkbox 
                                                id={`tax-${tax.id}`}
                                                checked={selectedTaxIds.has(tax.id)}
                                                onCheckedChange={(checked) => {
                                                    const newSet = new Set(selectedTaxIds);
                                                    if (checked) newSet.add(tax.id);
                                                    else newSet.delete(tax.id);
                                                    setSelectedTaxIds(newSet);
                                                }}
                                            />
                                            <Label htmlFor={`tax-${tax.id}`} className="text-sm font-normal cursor-pointer">
                                                {tax.name} ({tax.rate}%)
                                            </Label>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {documentToPrint?.type === 'Invoice' && businessProfile?.bankAccounts && businessProfile.bankAccounts.length > 0 && (
                            <div className="space-y-2">
                                <Label className="font-semibold">Select Bank Account(s) to display on invoice:</Label>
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
                                            <Label htmlFor={`bank-${acc.id}`} className="text-sm font-normal cursor-pointer">
                                                {acc.bankName} ({acc.accountNumber})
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
                                {documentToPrint && (
                                    <PrintableDocument 
                                        ref={printRef} 
                                        data={documentToPrint.jobOrder} 
                                        type={documentToPrint.type} 
                                        items={documentToPrint.items} 
                                        customInvoiceNumber={customInvoiceNumber}
                                        selectedBankAccounts={selectedBankAccounts}
                                        selectedTaxes={selectedTaxesList}
                                        hidePrices={hidePricesInQuote}
                                        recipientName={documentToPrint.recipientName}
                                        recipientAddress={documentToPrint.recipientAddress}
                                    />
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                            <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel}>
                                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4"/>}
                                Download Excel
                            </Button>
                        </div>
                        <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                            {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                            {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isWaybillDialogOpen} onOpenChange={setIsWaybillDialogOpen}>
                <DialogContent className="max-w-2xl">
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
                            <h4 className="font-semibold text-sm border-b pb-1">2. Select Items to Move</h4>
                            <div className="space-y-2">
                                {waybillJobOrder?.items.map(item => (
                                    <div key={item.id} className="flex items-center justify-between space-x-2 p-2 rounded-md border">
                                        <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`waybill-item-${item.id}`}
                                            checked={selectedWaybillItems[item.id] || false}
                                            onCheckedChange={() => handleWaybillItemToggle(item.id)}
                                        />
                                        <label htmlFor={`waybill-item-${item.id}`} className="text-sm font-medium leading-none flex-1">
                                            {item.description}
                                        </label>
                                        </div>
                                        {item.waybilled && (
                                            <Badge variant="secondary" className="text-[10px]">Previously Waybilled</Badge>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsWaybillDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmWaybillGeneration}>Confirm Movement & Print</Button>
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
                        <div className="grid grid-cols-2 gap-4 px-1 pt-2">
                             <div className="space-y-2">
                                <Label htmlFor="total-cost">Total Billed Cost</Label>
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
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Process Item Return</DialogTitle>
                        <DialogDescription>
                            Confirm the return of "{itemToReturn?.description}" and upload the customer's return waybill.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="return-waybill">Return Waybill Document</Label>
                            <Input 
                                id="return-waybill"
                                type="file"
                                onChange={(e) => setReturnWaybillFile(e.target.files ? e.target.files[0] : null)}
                                required
                            />
                        </div>
                         {isProcessingReturn && <Progress value={uploadProgress} />}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReturnDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmReturn} disabled={!returnWaybillFile || isProcessingReturn}>
                            {isProcessingReturn ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Undo2 className="mr-2 h-4 w-4" />}
                            Confirm Return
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
                        <Label htmlFor="new-customer-name">Name</Label>
                        <Input id="new-customer-name" name="name" defaultValue={newCustomerName} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-email">Email</Label>
                        <Input id="new-customer-email" name="email" type="email" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-phone">Phone</Label>
                        <Input id="new-customer-phone" name="phone" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-address">Address</Label>
                        <Textarea id="new-customer-address" name="address" placeholder="Customer physical address..." />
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
        </div>
    );
}

function formatNumber(num: number) {
    return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);
}
