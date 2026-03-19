
"use client";

import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage, Complaint, Task, User, JobMovement } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Paperclip, Link as LinkIcon, Loader2, FolderOpen, FileText, DollarSign, Edit2, MoreHorizontal, CheckCircle, UploadCloud, Check, Truck, ListChecks, RotateCcw, FileDown, FileSpreadsheet, MapPin, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPublicUrl, uploadFile } from "@/lib/firebase-storage";
import { useRouter, usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { doc, updateDoc, runTransaction, collection, query, where, getDocs, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PrintableDocument } from "@/components/printable-document";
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
    const { jobOrders, loggedInUser, requests, users, currency, workshopStages, workshopSettings, setJobOrders, complaints, updateComplaint, tasks, addTask, updateTask, businessProfile } = useSettings();
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    
    const [itemUsageOpen, setItemUsageOpen] = useState(false);
    const [editingRequestItem, setEditingRequestItem] = useState<RequestItem | null>(null);
    const [utilizedQuantity, setUtilizedQuantity] = useState<number>(0);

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
    const [waybillRecipientType, setWaybillRecipientType] = useState<'Customer' | 'Partner'>('Customer');
    const [waybillPartnerName, setWaybillPartnerName] = useState('');
    const [waybillPartnerAddress, setWaybillPartnerAddress] = useState('');
    const [waybillRemark, setWaybillRemark] = useState('');

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [documentToPrint, setDocumentToPrint] = useState<{ jobOrder: JobOrder; type: 'Invoice' | 'Waybill' | 'Quote' | 'Full Report'; items: JobOrderItem[]; recipientName?: string; recipientAddress?: string; remark?: string } | null>(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);


    const canUpdateUsageUnlimitedly = useMemo(() => {
        if (!loggedInUser) return false;
        const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
        return privilegedRoles.includes(loggedInUser.department);
    }, [loggedInUser]);

    const inProgressJobs = useMemo(() => {
        return jobOrders
            .filter(jo => jo.status === 'In Progress')
            .sort((a, b) => new Date(a.date).getTime() - new Date(a.date).getTime());
    }, [jobOrders]);
    
    const sortedWorkshopStages = useMemo(() => {
        return [...workshopStages].sort((a, b) => a.order - b.order);
    }, [workshopStages]);


    const jobOrderDetails = useMemo(() => {
        return inProgressJobs.map(job => {
            const jobRequests = requests.filter(r => r.jobOrderId === job.id).map(req => ({
                ...req,
                requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A'
            }));
            
            const normalizeDoc = (doc: string | DocumentReference): DocumentReference => 
                typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;

            const jobDocuments = (job.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: 'Direct', jobOrderId: job.id }));
            
            const requestDocuments = jobRequests.flatMap(req => 
                (req.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: `Request #${req.id.substring(0,5)}...`, jobOrderId: job.id }))
            );

            const allDocuments = [...jobDocuments, ...requestDocuments].filter(doc => !doc.isPrivate);
            
            const jobComplaints = complaints.filter(c => c.jobOrderId === job.id)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            const jobTasks = tasks.filter(t => t.jobOrderId === job.id).map(t => ({
                ...t,
                createdByInfo: users.find(u => u.id === t.createdBy),
                assigneesInfo: t.assignedToIds.map(id => users.find(u => u.id === id)).filter(Boolean) as User[],
            })).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

            return {
                ...job,
                requests: jobRequests,
                documents: allDocuments,
                complaints: jobComplaints,
                tasks: jobTasks,
            };
        });
    }, [inProgressJobs, requests, users, complaints, tasks]);
    
    const allPublicDocuments = useMemo(() => {
        return jobOrderDetails.flatMap(jod => jod.documents);
    }, [jobOrderDetails]);
    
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
    
                const newTotalCost = updatedItems.reduce((acc, item) => {
                    const quantityToUse = item.utilizedQuantity !== undefined ? item.utilizedQuantity : item.quantity;
                    return acc + (item.price * quantityToUse);
                }, 0);
    
                transaction.update(requestRef, { items: updatedItems, totalCost: newTotalCost });
    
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
                const updatedRequest = { ...currentRequestData, items: updatedItems, totalCost: newTotalCost };
                setSelectedRequest(updatedRequest);
            });
    
            setItemUsageOpen(false);
            setEditingRequestItem(null);
            toast({ title: "Item usage and cost updated" });
    
        } catch (error: any) {
            toast({ title: "Error updating usage", description: error.message, variant: "destructive" });
        }
    };

    const handleStageToggle = async (jobId: string, itemId: string, stageId: string, isChecked: boolean) => {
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

    const handleCompleteItem = async (jobId: string, itemId: string) => {
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;

        const updatedItems = job.items.map(i => 
            i.id === itemId ? { ...i, isCompleted: true } : i
        );

        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, { items: updatedItems });
    };

    const handleJobAction = async (jobId: string, newStatus: JobOrder['status']) => {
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
                                if (inventoryItem.quantity < item.quantity) {
                                    throw new Error(`Not enough stock for "${item.description}". Available: ${inventoryItem.quantity}, Required: ${item.quantity}`);
                                }
                                return { ref: invRef, newQuantity: inventoryItem.quantity - item.quantity };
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

                    transaction.update(jobRef, { status: newStatus });
                });

                toast({ title: `Job ${newStatus}`, description: "The job status has been updated and inventory deducted." });
            } catch (error: any) {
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
            toast({ title: "Error updating status", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenTaskDialog = (job: JobOrder) => {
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
        setSelectedWaybillItems({});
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
            toast({ title: "Partner Details Required", description: "Please enter partner details.", variant: "destructive" });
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
            const margin = 12.7;
            const usableWidth = pdfWidth - (margin * 2);
            const imgProps = pdf.getImageProperties(imgData);
            const imgHeight = (imgProps.height * usableWidth) / imgProps.width;
            
            let heightLeft = imgHeight;
            let position = margin;
            let page = 1;
            pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
            
            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, pdfWidth, margin, 'F');
            pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
            pdf.rect(0, 0, margin, pdfHeight, 'F');
            pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');

            heightLeft -= (pdfHeight - margin * 2);
            while (heightLeft > 0) {
                position = margin - (page * (pdfHeight - margin * 2));
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
                pdf.setFillColor(255, 255, 255);
                pdf.rect(0, 0, pdfWidth, margin, 'F');
                pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
                pdf.rect(0, 0, margin, pdfHeight, 'F');
                pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');
                heightLeft -= (pdfHeight - margin * 2);
                page++;
            }

            const pdfBlob = pdf.output('blob');
            const fileName = `Waybill-${documentToPrint.jobOrder.jobOrderNumber}.pdf`;
            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, filePath);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');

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
        } catch (error: any) {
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
            link.download = `Waybill-${documentToPrint.jobOrder.jobOrderNumber}.xls`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast({ title: "Excel Downloaded" });
        } catch (error: any) {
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
            />

            <div className="space-y-6">
                {jobOrderDetails.length > 0 ? (
                    jobOrderDetails.map(job => {
                        const allItemsIndividuallyCompleted = job.items.every(item => item.isCompleted);
                        const hasCompletedItems = job.items.some(item => item.isCompleted);
                        const lastMovement = job.movements && job.movements.length > 0 ? job.movements[job.movements.length - 1] : null;

                        return (
                            <Card key={job.id}>
                                <CardHeader>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <CardTitle>Job Order #{job.jobOrderNumber}</CardTitle>
                                            <CardDescription>For {job.customerName}</CardDescription>
                                            {job.deadline && (
                                                <p className="text-sm text-muted-foreground mt-1">
                                                    Deadline: {format(new Date(job.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNowStrict(new Date(job.deadline), { addSuffix: true })})
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {job.type === 'Rental' && allItemsIndividuallyCompleted && (
                                                <Button onClick={() => handleJobAction(job.id, 'Rented Out')}>
                                                    <Truck className="mr-2 h-4 w-4" /> Dispatch Rental
                                                </Button>
                                            )}
                                            {job.type !== 'Rental' && allItemsIndividuallyCompleted && (
                                                <Button onClick={() => handleJobAction(job.id, 'Completed')}>
                                                    <CheckCircle className="mr-2 h-4 w-4" /> Complete Job
                                                </Button>
                                            )}
                                            <Button variant="outline" size="sm" onClick={() => handleOpenWaybillDialog(job)} disabled={!hasCompletedItems}>
                                                <FileText className="mr-2 h-4 w-4" /> Generate Waybill
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={() => handleOpenTaskDialog(job)}>
                                                <ListChecks className="mr-2 h-4 w-4" /> Create Task
                                            </Button>
                                            <Button variant="outline" size="sm" onClick={() => handleOpenUploadDialog(job)}>
                                                <UploadCloud className="mr-2 h-4 w-4" /> Upload Document
                                            </Button>
                                        </div>
                                    </div>
                                </CardHeader>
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
                                                const allStagesChecked = (item.completedStages?.length || 0) === sortedWorkshopStages.length;
                                                return (
                                                    <div key={item.id} className="p-4 border rounded-lg">
                                                        <p className="font-medium mb-3">{item.description} (Qty: {item.quantity})</p>
                                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                                            <div className="flex flex-wrap items-center gap-4 sm:gap-8">
                                                                {sortedWorkshopStages.map((stage) => (
                                                                    <div key={stage.id} className="flex items-center space-x-2">
                                                                        <Checkbox
                                                                            id={`${job.id}-${item.id}-${stage.id}`}
                                                                            checked={(item.completedStages || []).includes(stage.id)}
                                                                            onCheckedChange={(checked) => handleStageToggle(job.id, item.id, stage.id, !!checked)}
                                                                            disabled={item.isCompleted}
                                                                        />
                                                                        <label
                                                                            htmlFor={`${job.id}-${item.id}-${stage.id}`}
                                                                            className={`text-sm font-medium leading-none ${item.isCompleted ? 'text-muted-foreground' : ''}`}
                                                                        >
                                                                            {stage.name}
                                                                        </label>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                            <div>
                                                                {item.isCompleted ? (
                                                                    <Badge variant="default"><CheckCircle className="mr-2 h-4 w-4" />Item Completed</Badge>
                                                                ) : allStagesChecked ? (
                                                                    <Button size="sm" onClick={() => handleCompleteItem(job.id, item.id)}>
                                                                        Complete Item
                                                                    </Button>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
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
                                        <h3 className="text-lg font-semibold mb-4">All Documents</h3>
                                        <div className="space-y-2">
                                            {job.documents.length > 0 ? (
                                                job.documents.map(doc => (
                                                    <div key={doc.path} className="flex items-center justify-between p-2 border rounded-md">
                                                        <div className="flex items-center gap-2 text-sm overflow-hidden">
                                                            <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                            <div className="flex flex-col overflow-hidden">
                                                                <span className="truncate flex-1 font-medium">{doc.path.split('/').pop()}</span>
                                                                <span className="text-xs text-muted-foreground">{doc.source}</span>
                                                            </div>
                                                        </div>
                                                        {documentUrls[doc.path] ? (
                                                            <Button variant="ghost" size="sm" asChild className="flex-shrink-0">
                                                                <a href={documentUrls[doc.path]} target="_blank" rel="noopener noreferrer"><LinkIcon className="mr-2 h-4 w-4" /> View</a>
                                                            </Button>
                                                        ) : <Loader2 className="h-4 w-4 animate-spin flex-shrink-0"/>}
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-sm text-muted-foreground text-center pt-4 italic">No public documents for this job.</p>
                                            )}
                                        </div>
                                    </div>

                                </CardContent>
                            </Card>
                        )
                    })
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
            
            {/* Item Usage Dialog */}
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

            <DocumentUploadDialog
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                jobOrder={selectedJobForUpload}
                onUploadComplete={handleUploadComplete}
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
                            <h4 className="font-semibold text-sm border-b pb-1">2. Select Items to Move</h4>
                            <div className="space-y-2">
                                {waybillJobOrder?.items.filter(item => item.isCompleted).map(item => (
                                    <div key={item.id} className="flex items-center justify-between space-x-2 p-2 rounded-md border">
                                        <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`waybill-item-ws-${item.id}`}
                                            checked={selectedWaybillItems[item.id] || false}
                                            onCheckedChange={() => handleWaybillItemToggle(item.id)}
                                        />
                                        <label htmlFor={`waybill-item-ws-${item.id}`} className="text-sm font-medium leading-none flex-1">
                                            {item.description}
                                        </label>
                                        </div>
                                        {item.waybilled && (
                                            <Badge variant="secondary" className="text-[10px]">Previously Waybilled</Badge>
                                        )}
                                    </div>
                                ))}
                                {waybillJobOrder?.items.filter(item => item.isCompleted).length === 0 && (
                                    <p className="text-sm text-muted-foreground text-center py-4">No completed items to waybill.</p>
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
                        <DialogTitle>Print Preview: {documentToPrint?.type}</DialogTitle>
                        <DialogDescription>Review the document before printing or downloading.</DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 min-h-0">
                        <ScrollArea className="h-full bg-secondary rounded-md p-4">
                            <div className="flex justify-center">
                                {documentToPrint && (
                                    <PrintableDocument 
                                        ref={printRef} 
                                        data={documentToPrint.jobOrder} 
                                        type={documentToPrint.type} 
                                        items={documentToPrint.items} 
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
        </div>
    );
}
