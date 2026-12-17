

"use client";

import { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format, formatDistanceToNowStrict, intervalToDuration, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, X, CheckCircle, ArrowRightLeft, PlusCircle, Trash2, ExternalLink, Edit2, FileText, Edit, Eye, Paperclip, Bell, ListChecks, Play, Square, ThumbsDown, UserCheck, Search, ThumbsUp, Send, UserPlus, Loader2, RotateCcw, XCircle } from 'lucide-react';
import {
  RequisitionReviewActionModal,
  ReviewModalActionMode,
} from '@/components/requisition-review-action-modal';
import {
  getRequisitionWorkflowTab,
  submitReviewedForApproval,
  returnRequestForReReview,
  cancelRequestAtReview,
} from '@/lib/request-signatory-actions';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { doc, updateDoc, deleteDoc, runTransaction, collection, query, where, getDocs, limit, Transaction, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getPublicUrl } from '@/lib/firebase-storage';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getDashboardColumns, getAssignedRequestsColumns, type DashboardRequestRow } from "./columns";
import { Reminder, Request, InventoryItem, RequestItem, DocumentReference, Task, AssetReport, User } from "@/lib/types";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn, sanitizeFirestoreData } from '@/lib/utils';


const EMPTY_REMINDER: Partial<Reminder> = {
  assignedTo: "",
  message: "",
  dueDate: new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().split('T')[0],
  status: "Pending",
  relatedRequestId: "",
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


export default function DashboardPage() {
    const { 
        loggedInUser, 
        requests, 
        jobOrders, 
        currency, 
        users, 
        logout,
        reminders,
        addReminder,
        updateReminder,
        deleteReminder,
        tasks,
        updateTask,
        assetReports,
        updateAssetReport,
    } = useSettings();
    const { toast } = useToast();
    const router = useRouter();
    
    const [currentDateTime, setCurrentDateTime] = useState(new Date());
    const [isReminderDialogOpen, setIsReminderDialogOpen] = useState(false);
    const [editingReminder, setEditingReminder] = useState<Partial<Reminder> | null>(null);
    const [isReminderPreview, setIsReminderPreview] = useState(false);

    const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
    const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
    
    const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
    const [requestToPreview, setRequestToPreview] = useState<DashboardRequestRow | null>(null);
    
    const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
    const [reviewingRequest, setReviewingRequest] = useState<DashboardRequestRow | null>(null);
    const [dashboardReviewModal, setDashboardReviewModal] = useState<{ request: Request; mode: ReviewModalActionMode } | null>(null);
    const [isReassignDialogOpen, setIsReassignDialogOpen] = useState(false);
    const [reassigningTo, setReassigningTo] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);


    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    
    const [itemUsageOpen, setItemUsageOpen] = useState(false);
    const [editingRequestItem, setEditingRequestItem] = useState<RequestItem | null>(null);
    const [utilizedQuantity, setUtilizedQuantity] = useState<number>(0);
    
    const [isTaskPreviewOpen, setIsTaskPreviewOpen] = useState(false);
    const [taskToPreview, setTaskToPreview] = useState<any | null>(null);
    
    const [isTaskEditOpen, setIsTaskEditOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
    const [dueTime, setDueTime] = useState("17:00");
    
    const [isTaskReassignDialogOpen, setIsTaskReassignDialogOpen] = useState(false);
    const [taskToReassign, setTaskToReassign] = useState<Task | null>(null);
    const [newAssigneeIds, setNewAssigneeIds] = useState<string[]>([]);
    
    const [isResponseDialogOpen, setIsResponseDialogOpen] = useState(false);
    const [reportToRespond, setReportToRespond] = useState<AssetReport | null>(null);
    const [responseContent, setResponseContent] = useState("");

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentDateTime(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    const canUpdateUsageUnlimitedly = useMemo(() => {
        if (!loggedInUser) return false;
        const privilegedRoles = ['Owner', 'Administrator', 'Manager', 'Workshop Manager'];
        return privilegedRoles.includes(loggedInUser.department);
    }, [loggedInUser]);

     const assignedRequests = useMemo<DashboardRequestRow[]>(() => {
        if (!loggedInUser) return [];

        const purchaseRequests: DashboardRequestRow[] = requests
            .filter(req => {
                const currentLevel = req.currentApprovalLevel ?? 0;
                const requiredApprovers = req.approvalHierarchy?.[currentLevel]?.userIds || req.assignedToIds || [];
                return requiredApprovers.includes(loggedInUser.id) && (req.status === 'Pending' || req.status === 'For Review');
            })
            .map(req => ({
                ...req,
                jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                requester: users.find(u => u.id === req.requestedById),
                isAssetReport: false,
            }));

        const pendingAssetReports: DashboardRequestRow[] = assetReports
            .filter(rep => rep.assignedToIds?.includes(loggedInUser.id) && rep.status === 'Pending')
            .map(rep => ({
                ...rep,
                requester: users.find(u => u.id === rep.requestedBy),
                isAssetReport: true,
            }));
            
        const submittedForReview: DashboardRequestRow[] = assetReports
            .filter(rep => rep.requestedBy === loggedInUser.id && rep.status === 'Submitted')
            .map(rep => ({
                ...rep,
                requester: users.find(u => u.id === rep.reportedBy),
                isAssetReport: true,
            }));
            
        return [...purchaseRequests, ...pendingAssetReports, ...submittedForReview]
            .sort((a, b) => new Date(b.isAssetReport ? (b as AssetReport).requestDate : (b as Request).date).getTime() - new Date(a.isAssetReport ? (a as AssetReport).requestDate : (a as Request).date).getTime());
    }, [loggedInUser, requests, assetReports, jobOrders, users]);

    const myMaterialRequests = useMemo<DashboardRequestRow[]>(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => {
                // If requestedById is specified, this request belongs to that specific user (even if created on their behalf)
                if (req.requestedById) {
                    return req.requestedById === loggedInUser.id;
                }
                // Fallback for legacy requests without requestedById: match createdBy
                return req.createdBy === loggedInUser.id;
            })
            .map(req => {
                let approverName = 'N/A';
                if (req.approvedById) {
                    approverName = users.find(u => u.id === req.approvedById)?.name || 'N/A';
                }
                return {
                    ...req,
                    jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                    assignee: { name: approverName },
                }
            })
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, requests, jobOrders, users]);
    
    const myReminders = useMemo(() => {
        if (!loggedInUser) return [];
        return reminders
          .filter(r => r.assignedTo === loggedInUser.id)
          .map(r => ({
            ...r,
            createdByInfo: users.find(u => u.id === r.createdBy),
            relatedRequestInfo: requests.find(req => req.id === r.relatedRequestId)
          }))
          .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [reminders, users, requests, loggedInUser]);

    const sentReminders = useMemo(() => {
        if (!loggedInUser) return [];
        return reminders
          .filter(r => r.createdBy === loggedInUser.id && r.assignedTo !== loggedInUser.id)
          .map(r => ({
            ...r,
            assignedToInfo: users.find(u => u.id === r.assignedTo),
            relatedRequestInfo: requests.find(req => req.id === r.relatedRequestId)
          }))
          .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [reminders, users, requests, loggedInUser]);

    const myTasks = useMemo(() => {
        if (!loggedInUser || !tasks) return [];
        return tasks
            .filter(t => t.assignedToIds.includes(loggedInUser.id) && t.status !== 'Completed' && t.status !== 'Rejected')
            .map(t => ({
                ...t,
                jobOrder: jobOrders.find(j => j.id === t.jobOrderId),
                createdByInfo: users.find(u => u.id === t.createdBy),
            }))
            .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [tasks, loggedInUser, jobOrders, users]);

    const handleOpenReviewDialog = (request: DashboardRequestRow) => {
        setReviewingRequest(request);
        setIsReviewDialogOpen(true);
    };

    const handleApprove = async (request: DashboardRequestRow) => {
        if (!loggedInUser) return;
        setIsSubmitting(true);
        try {
            if (request.isAssetReport) {
                // Asset report approval logic doesn't exist yet, handle later
            } else {
                const req = request as Request;
                const currentLevel = req.currentApprovalLevel ?? 0;
                const nextLevel = currentLevel + 1;

                const newApproval = {
                    userId: loggedInUser.id,
                    userName: loggedInUser.name,
                    date: new Date().toISOString(),
                };
                const updatedApprovals = [...(req.approvals || []), newApproval];
                
                let updateData: Partial<Request> = {
                    approvals: updatedApprovals,
                    currentApprovalLevel: nextLevel,
                };
                
                if (!req.approvalHierarchy || nextLevel >= req.approvalHierarchy.length) {
                    updateData.status = 'Approved';
                    updateData.workflowStage = 'approved';
                    updateData.approvedById = loggedInUser.id; // final approver
                } else {
                    updateData.assignedToIds = req.approvalHierarchy[nextLevel].userIds;
                }

                await updateDoc(doc(db, 'requests', request.id), updateData);
                toast({ title: 'Request Approved' });
            }
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error approving request', description: error.message, variant: 'destructive' });
        } finally {
            setIsSubmitting(false);
            setIsReviewDialogOpen(false);
        }
    };

    const handleReject = async (request: DashboardRequestRow) => {
        if (!loggedInUser) return;
        setIsSubmitting(true);
         try {
            if (request.isAssetReport) {
                // Asset report rejection logic
            } else {
                await updateDoc(doc(db, 'requests', request.id), {
                    status: 'Rejected',
                    workflowStage: 'cancelled',
                    cancelledById: loggedInUser.id,
                    cancelledByName: loggedInUser.name,
                    cancelledAt: new Date().toISOString(),
                    assignedToIds: [],
                });
                toast({ title: 'Request Rejected / Cancelled', variant: 'destructive' });
            }
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error rejecting request', description: error.message, variant: 'destructive' });
        } finally {
            setIsSubmitting(false);
            setIsReviewDialogOpen(false);
        }
    };
    
    const handleReassign = async () => {
        if (!reviewingRequest || !reassigningTo || !loggedInUser) return;
        
        setIsSubmitting(true);
        try {
            if (reviewingRequest.isAssetReport) {
                 await updateDoc(doc(db, 'asset_reports', reviewingRequest.id), {
                    assignedToIds: [reassigningTo]
                });
            } else {
                const req = reviewingRequest as Request;
                const newApproval = {
                    userId: loggedInUser.id,
                    userName: loggedInUser.name,
                    date: new Date().toISOString(),
                };
                const updatedApprovals = [...(req.approvals || []), newApproval];
                
                await updateDoc(doc(db, 'requests', reviewingRequest.id), {
                    approvals: updatedApprovals,
                    assignedToIds: [reassigningTo],
                    status: 'For Review', // Ensure it stays in review
                });
            }
            toast({ title: 'Request Approved & Re-assigned' });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error re-assigning request', description: error.message, variant: 'destructive' });
        } finally {
            setIsSubmitting(false);
            setIsReassignDialogOpen(false);
            setIsReviewDialogOpen(false);
        }
    };
    
    const handleAcknowledgeReport = async (reportId: string) => {
        try {
            await updateAssetReport(reportId, { status: 'Acknowledged' });
            toast({ title: 'Report Acknowledged' });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error', description: error.message, variant: 'destructive' });
        }
    };
    
    const handleConfirmDashboardReviewAction = async ({
        mode,
        selectedUserId,
        note,
    }: {
        mode: ReviewModalActionMode;
        selectedUserId?: string;
        note: string;
    }) => {
        if (!dashboardReviewModal?.request || !loggedInUser) return;
        const targetReq = dashboardReviewModal.request;
        const targetUser = selectedUserId ? users.find((u) => u.id === selectedUserId) : undefined;
        try {
            if (mode === "move_to_approval" && targetUser) {
                await submitReviewedForApproval({
                    request: targetReq,
                    approverUser: targetUser,
                    reviewerUser: loggedInUser,
                    actorUser: loggedInUser,
                    reviewNote: note,
                });
                toast({
                    title: "Moved for Approval",
                    description: `Reviewed and sent to ${targetUser.name}'s Dashboard for Approval.`,
                });
            } else if (mode === "return_to_review" && targetUser) {
                await returnRequestForReReview({
                    request: targetReq,
                    reviewerUser: targetUser,
                    actorUser: loggedInUser,
                    reason: note,
                });
                toast({
                    title: "Returned to Review",
                    description: `Sent back to ${targetUser.name}'s Dashboard for re-review.`,
                });
            } else if (mode === "cancel_request") {
                await cancelRequestAtReview({
                    request: targetReq,
                    actorUser: loggedInUser,
                    reason: note,
                });
                toast({
                    title: "Request Cancelled",
                    description: "Moved to Cancelled and removed from active queues.",
                    variant: "destructive",
                });
            }
            setIsReviewDialogOpen(false);
        } catch (err: any) {
            toast({
                title: "Action Failed",
                description: err.message || "Could not update request workflow.",
                variant: "destructive",
            });
        }
    };

    const handleOpenRequestPreview = (request: DashboardRequestRow) => {
        setRequestToPreview(request);
        setIsPreviewDialogOpen(true);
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
        if (!selectedRequest || !editingRequestItem) return;

        try {
            await runTransaction(db, async (transaction: Transaction) => {
                const requestRef = doc(db, "requests", selectedRequest.id);
                const requestDoc = await transaction.get(requestRef);

                if (!requestDoc.exists()) {
                    throw new Error("Request document not found!");
                }
                const currentRequestData = requestDoc.data() as Request;

                // --- Start of Read Phase ---
                const inventoryAdjustments: { ref: any; newQuantity: number }[] = [];

                const updatedItems = currentRequestData.items.map(item =>
                    item.id === editingRequestItem.id ? { ...item, utilizedQuantity } : item
                );
                
                const allItemsUpdated = updatedItems.every(item => item.utilizedQuantity !== undefined);
                const newStatus = allItemsUpdated ? 'Completed' : currentRequestData.status;

                // If the entire request is now completed, prepare the final inventory adjustment.
                if (newStatus === 'Completed' && currentRequestData.status !== 'Completed') {
                    for (const item of updatedItems) {
                        if (item.inventoryItemId) {
                            const inventoryItemRef = doc(db, 'inventory', item.inventoryItemId);
                            const inventoryDoc = await transaction.get(inventoryItemRef);

                            if (inventoryDoc.exists()) {
                                const inventoryItem = inventoryDoc.data() as InventoryItem;
                                const quantityToSubtract = item.utilizedQuantity || 0;
                                const newQuantity = (inventoryItem.quantity || 0) - quantityToSubtract;
                                inventoryAdjustments.push({ ref: inventoryItemRef, newQuantity });
                            }
                        }
                    }
                }
                // --- End of Read Phase ---

                // --- Start of Write Phase ---
                transaction.update(requestRef, sanitizeFirestoreData({
                    items: updatedItems,
                    status: newStatus,
                }));

                inventoryAdjustments.forEach(adj => {
                    transaction.update(adj.ref, { quantity: adj.newQuantity });
                });
                // --- End of Write Phase ---

                // Optimistically update local state for UI responsiveness after successful transaction
                const updatedRequest = { ...currentRequestData, items: updatedItems, status: newStatus };
                setSelectedRequest(updatedRequest);

                if (allItemsUpdated) {
                    setRequestDetailsOpen(false);
                }
            });

            setItemUsageOpen(false);
            setEditingRequestItem(null);
            toast({ title: "Item usage updated" });

        } catch (error: any) {
            console.error("Transaction failed: ", error);
            toast({ title: "Error updating usage", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenReminderDialog = (reminder: Partial<Reminder> | null, isPreview: boolean = false) => {
        setEditingReminder(reminder ? { ...reminder } : { ...EMPTY_REMINDER });
        setIsReminderPreview(isPreview);
        setIsReminderDialogOpen(true);
    };

    const handleSaveReminder = async () => {
        if (!editingReminder || !loggedInUser || !editingReminder.assignedTo || !editingReminder.message || !editingReminder.dueDate) {
            toast({ title: "Missing Information", description: "Please fill out all required fields.", variant: "destructive" });
            return;
        }

        const reminderData = {
            createdBy: editingReminder.id ? editingReminder.createdBy : loggedInUser.id,
            assignedTo: editingReminder.assignedTo,
            message: editingReminder.message,
            dueDate: editingReminder.dueDate,
            status: editingReminder.status || 'Pending',
            relatedRequestId: editingReminder.relatedRequestId === 'none' ? '' : editingReminder.relatedRequestId || '',
            createdAt: editingReminder.id ? editingReminder.createdAt : new Date().toISOString(),
        };

        try {
            if (editingReminder.id) {
                await updateReminder(editingReminder.id, reminderData);
                toast({ title: "Reminder Updated" });
            } else {
                await addReminder(reminderData as Omit<Reminder, 'id' | 'businessId'>);
                toast({ title: "Reminder Created" });
            }
            setIsReminderDialogOpen(false);
            setEditingReminder(null);
        } catch(error: any) {
              console.error("Application error:", error);
            toast({ title: "Error saving reminder", description: error.message, variant: "destructive" });
        }
    };

    const handleDeleteReminder = async (id: string) => {
        try {
            await deleteReminder(id);
            toast({ title: "Reminder Deleted", variant: "destructive" });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error deleting reminder", description: error.message, variant: "destructive" });
        }
    };

    const handleCompleteReminder = async (reminder: Reminder) => {
        try {
            await deleteReminder(reminder.id);
            toast({ title: `Reminder Completed` });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error completing reminder", description: error.message, variant: "destructive" });
        }
    };

    const handlePreviewDocument = async (doc: DocumentReference) => {
        if (!loggedInUser?.businessId) return;
        try {
            const url = await getPublicUrl(loggedInUser.businessId, doc.path);
            const extension = doc.path.split('.').pop()?.toLowerCase();
            let fileType = 'application/octet-stream'; // default
            if (extension === 'pdf') fileType = 'application/pdf';
            else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
            else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
            
            setPreviewFile({
                url,
                name: doc.path.split('/').pop() || 'Document',
                type: fileType, 
            });
            setIsDocPreviewOpen(true);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ variant: 'destructive', title: 'Error Loading Document', description: error.message });
        }
    };

    const handleTaskAction = async (task: Task, newStatus: Task['status']) => {
        const now = new Date().toISOString();
        let updateData: Partial<Task> = { status: newStatus, statusUpdatedAt: now };
        if (newStatus === 'In Progress' && !task.startedAt) {
            updateData.startedAt = now;
        } else if (newStatus === 'Completed') {
            updateData.completedAt = now;
        }
        await updateTask(task.id, updateData);
        toast({ title: `Task status updated to "${newStatus}"` });
    };

    const handleOpenReassignDialog = (task: Task) => {
        setTaskToReassign(task);
        setNewAssigneeIds(task.assignedToIds); // Pre-fill with current assignees
        setIsTaskReassignDialogOpen(true);
    };
    
    const handleConfirmReassign = async () => {
        if (!taskToReassign || newAssigneeIds.length === 0) {
            toast({ title: 'Please select at least one assignee.', variant: 'destructive' });
            return;
        }
        try {
            await updateTask(taskToReassign.id, { assignedToIds: newAssigneeIds });
            toast({ title: 'Task Re-assigned' });
            setIsTaskReassignDialogOpen(false);
            setTaskToReassign(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error Re-assigning Task', description: error.message, variant: 'destructive' });
        }
    };
    
    const handleOpenResponseDialog = (report: AssetReport) => {
        setReportToRespond(report);
        setResponseContent("");
        setIsResponseDialogOpen(true);
    };

    const handleSaveResponse = async () => {
        if (!reportToRespond || !responseContent.trim() || !loggedInUser) {
            toast({ title: 'Response cannot be empty.', variant: 'destructive'});
            return;
        }
        try {
            await updateAssetReport(reportToRespond.id, {
                report: responseContent,
                status: 'Submitted',
                submissionDate: new Date().toISOString(),
                reportedBy: loggedInUser.id,
            });
            
            // Create a reminder for the original requester
            if (reportToRespond.requestedBy) {
                await addReminder({
                    assignedTo: reportToRespond.requestedBy,
                    message: `Report submitted by ${loggedInUser.name} for: ${reportToRespond.assetNames.join(', ')}.`,
                    dueDate: new Date().toISOString(),
                    status: 'Pending',
                    createdBy: loggedInUser.id,
                    relatedRequestId: reportToRespond.id,
                    createdAt: new Date().toISOString(),
                });
            }

            toast({ title: 'Report Submitted'});
            setIsResponseDialogOpen(false);
            setReportToRespond(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error Submitting Report', description: error.message, variant: 'destructive' });
        }
    };

    const TaskCard = ({ task, now }: { task: any, now: Date }) => {
        const [timeRemaining, setTimeRemaining] = useState('');
    
        useEffect(() => {
            const updateTimer = () => {
                const due = parseISO(task.dueDate);
                if (task.status === 'Completed' || task.status === 'Rejected') {
                    if (task.statusUpdatedAt) {
                        const updated = parseISO(task.statusUpdatedAt);
                        if (updated > due) {
                            setTimeRemaining('Overdue');
                            return;
                        }
                        const duration = intervalToDuration({ start: updated, end: due });
                        const parts = [
                            duration.days ? `${duration.days}d` : '',
                            duration.hours ? `${String(duration.hours).padStart(2, '0')}` : '00',
                            duration.minutes ? `${String(duration.minutes).padStart(2, '0')}` : '00',
                            duration.seconds ? `${String(duration.seconds).padStart(2, '0')}` : '00',
                        ];
                        setTimeRemaining(duration.days ? `${parts[0]} ${parts[1]}:${parts[2]}:${parts[3]}` : `${parts[1]}:${parts[2]}:${parts[3]}`);
                    } else {
                       setTimeRemaining(task.status);
                    }
                    return;
                }
    
                if (now > due) {
                    setTimeRemaining('Overdue');
                    return;
                }
    
                const duration = intervalToDuration({ start: now, end: due });
                const parts = [
                    duration.days ? `${duration.days}d` : '',
                    duration.hours ? `${String(duration.hours).padStart(2, '0')}` : '00',
                    duration.minutes ? `${String(duration.minutes).padStart(2, '0')}` : '00',
                    duration.seconds ? `${String(duration.seconds).padStart(2, '0')}` : '00',
                ];
                
                if (duration.days) {
                     setTimeRemaining(`${parts[0]} ${parts[1]}:${parts[2]}:${parts[3]}`);
                } else {
                    setTimeRemaining(`${parts[1]}:${parts[2]}:${parts[3]}`);
                }
            };
    
            updateTimer();
            const timerId = setInterval(updateTimer, 1000);
            return () => clearInterval(timerId);
        }, [now, task.dueDate, task.status, task.statusUpdatedAt]);
        
        const handleOpenTaskPreview = (task: any) => {
            setTaskToPreview(task);
            setIsTaskPreviewOpen(true);
        };
        
        const handleOpenTaskEdit = (task: Task) => {
            setEditingTask(task);
            setDueTime(format(new Date(task.dueDate), 'HH:mm'));
            setIsTaskEditOpen(true);
        };

        return (
            <Card className="relative">
                <CardContent className="p-4 space-y-3">
                    <div className="flex justify-between items-start">
                        <p className="font-semibold pr-4">{task.description}</p>
                         <div className="flex items-center gap-2">
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenTaskPreview(task)}>
                                <Eye className="h-4 w-4"/>
                            </Button>
                        </div>
                    </div>
                    <Separator />
                    <div className="space-y-2">
                        <div className="text-xs text-muted-foreground">
                            <span>Job: <span className="font-medium">#{task.jobOrder?.jobOrderNumber}</span> ({task.jobOrder?.description})</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                            <span>Assigned by: <span className="font-medium">{task.createdByInfo?.name}</span></span>
                        </div>
                        <div className="space-y-1">
                            <div className="flex justify-between items-center text-xs text-muted-foreground">
                                <span>Time Remaining</span>
                                <Badge variant={timeRemaining === 'Overdue' ? 'destructive' : 'outline'} className="font-mono text-sm">
                                    {timeRemaining}
                                </Badge>
                            </div>
                        </div>
                    </div>
                    <Separator />
                    <div className="flex justify-end items-center gap-2">
                        {task.status === 'Pending' && (
                            <>
                                <Button size="sm" variant="destructive" onClick={() => handleTaskAction(task, 'Rejected')} title="Reject"><ThumbsDown className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Reject</span></Button>
                                <Button size="sm" variant="outline" onClick={() => handleOpenReassignDialog(task)} title="Re-assign"><UserCheck className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Re-assign</span></Button>
                                <Button size="sm" onClick={() => handleTaskAction(task, 'In Progress')} title="Accept & Start"><Play className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Accept & Start</span></Button>
                            </>
                        )}
                         {task.status === 'In Progress' && (
                            <Button size="sm" onClick={() => handleTaskAction(task, 'Completed')} title="Mark as Completed"><CheckCircle className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Mark as Completed</span></Button>
                         )}
                    </div>
                </CardContent>
            </Card>
        );
    };
    
    const ReminderCard = ({ reminder, isSent = false }: { reminder: any, isSent?: boolean }) => {
      const isOverdue = new Date(reminder.dueDate) < new Date() && reminder.status === 'Pending';
      return (
        <Card className={`relative ${reminder.status === 'Completed' ? 'bg-muted/50 text-muted-foreground' : ''}`}>
            <CardContent className="p-4 space-y-2">
                <div className="flex justify-between items-start">
                    <p className="font-semibold pr-4">{reminder.message}</p>
                    <div className="flex-shrink-0 flex items-center gap-2">
                         {isSent ? (
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenReminderDialog(reminder, false)}>
                                <Edit className="h-4 w-4" />
                            </Button>
                        ) : (
                             <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenReminderDialog(reminder, true)}>
                                <Eye className="h-4 w-4" />
                            </Button>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteReminder(reminder.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                        {!isSent && (
                            <Button size="sm" variant="outline" onClick={() => handleCompleteReminder(reminder)} title="Treated">
                                <Check className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Treated</span>
                            </Button>
                        )}
                    </div>
                </div>
                <Separator />
                <div className="text-xs text-muted-foreground space-y-1">
                    <div className="flex justify-between items-center">
                        <span>Due: <Badge variant={isOverdue ? "destructive" : "outline"}>{format(new Date(reminder.dueDate), "MMM dd, yyyy")}</Badge></span>
                        <span>{isSent ? `To: ${reminder.assignedToInfo?.name || 'N/A'}` : `From: ${reminder.createdByInfo?.name || 'N/A'}`}</span>
                    </div>
                    {reminder.relatedRequestInfo && (
                        <div>
                            <span>Related Request: <span className="font-medium">#{reminder.relatedRequestInfo.id.substring(0, 5)}...</span> ({reminder.relatedRequestInfo.description})</span>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
      );
    }
    
     const handleSaveTaskEdit = async () => {
        if (!editingTask || !loggedInUser?.businessId || !editingTask.description || !editingTask.assignedToIds || editingTask.assignedToIds.length === 0 || !editingTask.dueDate) {
            toast({ title: "Missing Information", description: "Please fill out all required task fields.", variant: "destructive" });
            return;
        }

        const [hours, minutes] = dueTime.split(':').map(Number);
        const datePart = new Date(editingTask.dueDate);
        const finalDueDate = new Date(datePart.getFullYear(), datePart.getMonth(), datePart.getDate(), hours, minutes);

        const taskData: Partial<Task> = {
            description: editingTask.description,
            assignedToIds: editingTask.assignedToIds,
            dueDate: finalDueDate.toISOString(),
        };

        try {
            await updateTask(editingTask.id, taskData);
            toast({ title: "Task Updated" });
            setIsTaskEditOpen(false);
            setEditingTask(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Saving Task", description: error.message, variant: "destructive" });
        }
    };

    const assignedRequestsColumns = useMemo(() => getAssignedRequestsColumns(handleOpenReviewDialog, handleAcknowledgeReport, handleOpenResponseDialog), [loggedInUser]);
    const dashboardColumns = useMemo(() => getDashboardColumns(handleOpenRequestDetails), []);


    if (!loggedInUser) {
        return <p>Loading user data...</p>;
    }

    return (
        <div className="space-y-8">
            <PageHeader 
                title={`Welcome back, ${loggedInUser.name}!`}
                description="Here's a quick overview of your assigned tasks and notifications."
            >
                <div className="flex gap-2">
                    <Button onClick={() => handleOpenReminderDialog(null)} variant="outline" title="New Reminder">
                        <Bell className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">New Reminder</span>
                    </Button>
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <Button variant="outline" title="Switch User">
                               <ArrowRightLeft className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Switch User</span>
                           </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure you want to switch user?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will log you out and take you to the sign-in page.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={logout}>Confirm</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </PageHeader>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2">
                        <CardDescription>{format(currentDateTime, 'EEEE, MMMM do')}</CardDescription>
                        <CardTitle className="text-5xl font-bold font-mono tracking-tighter">
                            {format(currentDateTime, 'h:mm:ss a')}
                        </CardTitle>
                    </CardHeader>
                </Card>
                <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>My Pending Tasks</CardDescription>
                            <CardTitle className="text-3xl">{myTasks.length}</CardTitle>
                        </CardHeader>
                    </Card>
                     <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Assigned Requests</CardDescription>
                            <CardTitle className="text-3xl">{assignedRequests.length}</CardTitle>
                        </CardHeader>
                    </Card>
                </div>
            </div>


             <Card>
                <CardHeader>
                    <CardTitle>My Assigned Tasks</CardTitle>
                    <CardDescription>Job-related tasks assigned to you. Accept a task to begin.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 max-h-96 overflow-y-auto">
                    {myTasks.length > 0 ? myTasks.map(t => <TaskCard key={t.id} task={t} now={currentDateTime} />) : <p className="text-sm text-muted-foreground">You have no pending tasks.</p>}
                </CardContent>
            </Card>
            
             <div className="grid md:grid-cols-2 gap-8">
                <Card>
                    <CardHeader>
                        <CardTitle>My Reminders</CardTitle>
                        <CardDescription>Tasks and reminders assigned to you.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 max-h-96 overflow-y-auto">
                        {myReminders.length > 0 ? myReminders.map(r => <ReminderCard key={r.id} reminder={r} />) : <p className="text-sm text-muted-foreground">You have no pending reminders.</p>}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Sent Reminders</CardTitle>
                        <CardDescription>Reminders you have sent to others.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 max-h-96 overflow-y-auto">
                        {sentReminders.length > 0 ? sentReminders.map(r => <ReminderCard key={r.id} reminder={r} isSent />) : <p className="text-sm text-muted-foreground">You have not sent any reminders.</p>}
                    </CardContent>
                </Card>
            </div>

            <Separator />

            <Card>
                <CardHeader>
                    <CardTitle>Assigned Requests for Review & Approval</CardTitle>
                    <CardDescription>
                        These are material requisitions and asset reports assigned to you for approval or processing.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <DataTable
                        columns={assignedRequestsColumns}
                        data={assignedRequests}
                     >
                        <DataTableToolbar
                            filterColumn="jobOrder"
                             statuses={[
                                { value: "Pending", label: "Pending" },
                                { value: "Submitted", label: "Submitted" },
                                { value: "For Review", label: "For Review" },
                            ]}
                        />
                     </DataTable>
                </CardContent>
            </Card>

            <Separator />

            <Card>
                 <CardHeader>
                    <CardTitle>My Requests Status</CardTitle>
                    <CardDescription>
                        Track the status of items you have requested.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <DataTable
                        columns={dashboardColumns}
                        data={myMaterialRequests}
                     >
                        <DataTableToolbar
                            filterColumn="jobOrder"
                            statuses={[
                                { value: "Approved", label: "Approved" },
                                { value: "Completed", label: "Completed" },
                            ]}
                        />
                     </DataTable>
                </CardContent>
            </Card>
            
            <Dialog open={isReminderDialogOpen} onOpenChange={setIsReminderDialogOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{isReminderPreview ? 'Reminder Details' : editingReminder?.id ? "Edit Reminder" : "Create New Reminder"}</DialogTitle>
                  </DialogHeader>
                  {editingReminder && (
                    <div className="space-y-4 py-4">
                      <fieldset disabled={isReminderPreview} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="assignTo">Assign To</Label>
                        <Select
                          required
                          value={editingReminder.assignedTo}
                          onValueChange={(value) => setEditingReminder(prev => ({...prev, assignedTo: value}))}
                        >
                          <SelectTrigger id="assignTo"><SelectValue placeholder="Select an employee..."/></SelectTrigger>
                          <SelectContent>
                            {users.map(user => (
                              <SelectItem key={user.id} value={user.id}>
                                {user.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                          <Label htmlFor="message">Reminder Message</Label>
                          <Textarea
                            id="message"
                            placeholder="Describe the task or reminder..."
                            value={editingReminder.message || ""}
                            onChange={(e) => setEditingReminder(prev => ({...prev, message: e.target.value}))}
                            rows={3}
                          />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="dueDate">Due Date</Label>
                        <Input
                            id="dueDate"
                            type="date"
                            value={editingReminder.dueDate ? format(new Date(editingReminder.dueDate), 'yyyy-MM-dd') : ''}
                            onChange={(e) => setEditingReminder(prev => ({...prev, dueDate: e.target.value}))}
                        />
                      </div>
                       <div className="space-y-2">
                        <Label htmlFor="relatedRequest">Related Request (Optional)</Label>
                        <Select
                          value={editingReminder.relatedRequestId || 'none'}
                          onValueChange={(value) => setEditingReminder(prev => ({...prev, relatedRequestId: value}))}
                        >
                          <SelectTrigger id="relatedRequest"><SelectValue placeholder="Link to a request..."/></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {requests.filter(req => req.status === 'Pending').map(req => (
                              <SelectItem key={req.id} value={req.id}>
                                #{req.id.substring(0, 5)}... ({req.description || 'No description'})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      </fieldset>
                    </div>
                  )}
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsReminderDialogOpen(false)}>Cancel</Button>
                    {!isReminderPreview && <Button onClick={handleSaveReminder}>Save Reminder</Button>}
                  </DialogFooter>
                </DialogContent>
            </Dialog>

             {/* Document Preview Dialog */}
            <Dialog open={isDocPreviewOpen} onOpenChange={setIsDocPreviewOpen}>
                <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col">
                    {previewFile && (
                        <>
                            <DialogHeader>
                                <DialogTitle>{previewFile.name}</DialogTitle>
                            </DialogHeader>
                            <div className="mt-4 flex-1 overflow-auto">
                                <PreviewContent fileUrl={previewFile.url} fileType={previewFile.type} />
                            </div>
                            <DialogFooter className="mt-4 flex-shrink-0">
                                <Button variant="outline" onClick={() => setIsDocPreviewOpen(false)}>Close</Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
            
            {/* Request Review Dialog */}
            <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
                 <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Review Request</DialogTitle>
                        <DialogDescription>
                            {reviewingRequest?.isAssetReport 
                                ? `Asset Report #${reviewingRequest?.id.substring(0, 5)}...`
                                : `Requisition #${reviewingRequest?.id.substring(0, 5)}...`
                            }
                        </DialogDescription>
                    </DialogHeader>
                    {reviewingRequest && (
                        <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                            {reviewingRequest.isAssetReport ? (
                                <>
                                    <div className="space-y-1">
                                        <h4 className="font-semibold text-sm">Asset(s)</h4>
                                        <p className="text-sm text-muted-foreground">{(reviewingRequest as AssetReport).assetNames.join(', ')}</p>
                                    </div>
                                    <Separator />
                                    <div className="space-y-1">
                                        <h4 className="font-semibold text-sm">Report / Request Details</h4>
                                        <p className="text-sm text-muted-foreground">{(reviewingRequest as AssetReport).report}</p>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {(() => {
                                            const reqItem = reviewingRequest as Request;
                                            const stage = getRequisitionWorkflowTab(reqItem);
                                            return (
                                                <>
                                                    <Badge variant="outline" className="text-xs">
                                                        Stage: {stage === 'review' ? 'In Review' : stage === 'pending_approval' ? 'Pending Approval' : 'Request'}
                                                    </Badge>
                                                    {reqItem.reviewedByName && (
                                                        <span className="text-xs text-indigo-700 font-medium">
                                                            Reviewed by {reqItem.reviewedByName}
                                                        </span>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                    {(reviewingRequest as Request).returnedForReviewReason && (
                                        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                                            <span className="font-semibold">Returned for Re-Review:</span>{' '}
                                            {(reviewingRequest as Request).returnedForReviewReason}
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <h4 className="font-semibold text-sm">Description</h4>
                                        <p className="text-sm text-muted-foreground">{(reviewingRequest as Request).description || "N/A"}</p>
                                    </div>
                                    <Separator />
                                    <div>
                                        <h4 className="font-semibold text-sm mb-2">Items Requested</h4>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Price</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {(((reviewingRequest as Request).items || [])).map(item => (
                                                    <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{currency}{(item.price ?? 0).toFixed(2)}</TableCell></TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                     <DialogFooter className="gap-2 flex-wrap sm:justify-end">
                        {reviewingRequest && !reviewingRequest.isAssetReport ? (() => {
                            const reqItem = reviewingRequest as Request;
                            const stage = getRequisitionWorkflowTab(reqItem);
                            return (
                                <>
                                    <Button
                                        variant="destructive"
                                        disabled={isSubmitting}
                                        onClick={() => setDashboardReviewModal({ request: reqItem, mode: "cancel_request" })}
                                    >
                                        <XCircle className="mr-2 h-4 w-4" /> Cancel Request
                                    </Button>
                                    {stage === 'review' && (
                                        <Button
                                            className="bg-indigo-600 hover:bg-indigo-700 text-white"
                                            disabled={isSubmitting}
                                            onClick={() => setDashboardReviewModal({ request: reqItem, mode: "move_to_approval" })}
                                        >
                                            <UserCheck className="mr-2 h-4 w-4" /> Move for Approval
                                        </Button>
                                    )}
                                    {stage === 'pending_approval' && (
                                        <Button
                                            variant="outline"
                                            className="border-amber-400 text-amber-800 hover:bg-amber-50"
                                            disabled={isSubmitting}
                                            onClick={() => setDashboardReviewModal({ request: reqItem, mode: "return_to_review" })}
                                        >
                                            <RotateCcw className="mr-2 h-4 w-4 text-amber-600" /> Send Back to Review
                                        </Button>
                                    )}
                                    <Button variant="outline" onClick={() => setIsReassignDialogOpen(true)} disabled={isSubmitting}>
                                        <UserPlus className="mr-2 h-4 w-4" /> Move/Re-assign
                                    </Button>
                                    {stage !== 'review' && (
                                        <Button onClick={() => handleApprove(reviewingRequest)} disabled={isSubmitting}>
                                            {isSubmitting ? <Loader2 className="animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />} Approve
                                        </Button>
                                    )}
                                </>
                            );
                        })() : (
                        <>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive" disabled={isSubmitting}>
                                    {isSubmitting ? <Loader2 className="animate-spin" /> : <X className="mr-2 h-4 w-4" />} Reject
                                </Button>
                            </AlertDialogTrigger>
                             <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                    <AlertDialogDescription>This action will reject the request.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => reviewingRequest && handleReject(reviewingRequest)}>Confirm Reject</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                         <Button variant="outline" onClick={() => setIsReassignDialogOpen(true)} disabled={isSubmitting}>
                            <UserPlus className="mr-2 h-4 w-4" /> Move/Re-assign
                        </Button>
                        <Button onClick={() => reviewingRequest && handleApprove(reviewingRequest)} disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />} Approve
                        </Button>
                        </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Re-assign Dialog */}
            <Dialog open={isReassignDialogOpen} onOpenChange={setIsReassignDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Approve & Re-assign Request</DialogTitle>
                        <DialogDescription>Your approval will be recorded. Select the next user to review this request.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <Label htmlFor="reassign-to">Next Approver</Label>
                        <Select onValueChange={setReassigningTo}>
                            <SelectTrigger id="reassign-to">
                                <SelectValue placeholder="Select a user..." />
                            </SelectTrigger>
                            <SelectContent>
                                {users.filter(u => u.id !== loggedInUser.id).map(user => (
                                    <SelectItem key={user.id} value={user.id}>{user.name} ({user.department})</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReassignDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleReassign} disabled={!reassigningTo || isSubmitting}>
                            {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : null}
                            Confirm & Re-assign
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>


            <RequisitionReviewActionModal
                isOpen={Boolean(dashboardReviewModal)}
                onClose={() => setDashboardReviewModal(null)}
                request={dashboardReviewModal?.request || null}
                mode={dashboardReviewModal?.mode || "move_to_approval"}
                users={users}
                loggedInUser={loggedInUser}
                onConfirm={handleConfirmDashboardReviewAction}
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

             <Dialog open={isTaskPreviewOpen} onOpenChange={setIsTaskPreviewOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Task Details</DialogTitle>
                    </DialogHeader>
                    {taskToPreview && (
                        <div className="py-4 space-y-4">
                            <div>
                                <Label className="text-muted-foreground">Task</Label>
                                <p className="font-semibold">{taskToPreview.description}</p>
                            </div>
                            <Separator/>
                            <div>
                                <Label className="text-muted-foreground">Associated Job</Label>
                                <p>#{taskToPreview.jobOrder?.jobOrderNumber} - {taskToPreview.jobOrder?.description}</p>
                            </div>
                             <div>
                                <Label className="text-muted-foreground">Assigned By</Label>
                                <p>{taskToPreview.createdByInfo?.name}</p>
                            </div>
                             <div>
                                <Label className="text-muted-foreground">Due Date</Label>
                                <p>{format(new Date(taskToPreview.dueDate), "PPP 'at' p")}</p>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={isTaskEditOpen} onOpenChange={setIsTaskEditOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Task for Job #{editingTask?.jobOrder?.jobOrderNumber}</DialogTitle>
                    </DialogHeader>
                    {editingTask && (
                         <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="task-description">Task Description</Label>
                                <Textarea
                                    id="task-description"
                                    placeholder="Describe the task to be performed..."
                                    value={editingTask.description || ''}
                                    onChange={(e) => setEditingTask(prev => prev ? { ...prev, description: e.target.value } : null)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="task-assignee">Assign To</Label>
                                <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" role="combobox" className="w-full justify-between">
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
                        <Button variant="outline" onClick={() => setIsTaskEditOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveTaskEdit}>Save Changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isTaskReassignDialogOpen} onOpenChange={setIsTaskReassignDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Re-assign Task</DialogTitle>
                        <DialogDescription>Select a new employee to assign this task to.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="reassign-task-assignee">Assign To</Label>
                        <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" className="w-full justify-between mt-2">
                                    <span className="truncate">
                                         {newAssigneeIds.length > 0
                                            ? newAssigneeIds.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ')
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
                                                const isSelected = newAssigneeIds.includes(user.id);
                                                return (
                                                    <CommandItem
                                                        key={user.id}
                                                        onSelect={() => {
                                                            setNewAssigneeIds(prev =>
                                                                isSelected
                                                                    ? prev.filter(id => id !== user.id)
                                                                    : [...prev, user.id]
                                                            );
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
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsTaskReassignDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmReassign}>Confirm Re-assignment</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isResponseDialogOpen} onOpenChange={setIsResponseDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Respond to Report Request</DialogTitle>
                        <DialogDescription>
                            Your response for: {reportToRespond?.assetNames.join(', ')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="response-content">Situation Report</Label>
                            <Textarea
                                id="response-content"
                                value={responseContent}
                                onChange={(e) => setResponseContent(e.target.value)}
                                placeholder="e.g., Diesel at 40%, no issues found."
                                rows={4}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsResponseDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveResponse}>Submit Report</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
    

    


    

    


