

"use client";

import { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format, formatDistanceToNowStrict, intervalToDuration, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, X, CheckCircle, ArrowRightLeft, PlusCircle, Trash2, ExternalLink, Edit2, FileText, Edit, Eye, Paperclip, Bell, ListChecks, Play, Square, ThumbsDown, UserCheck, Search, ThumbsUp, Send, UserPlus, Loader2, RotateCcw, XCircle, Info, ShieldCheck } from 'lucide-react';
import {
  RequisitionReviewActionModal,
  ReviewModalActionMode,
} from '@/components/requisition-review-action-modal';
import { DashboardNewRequestModal } from '@/components/dashboard-new-request-modal';
import { DashboardNewJobOrderModal } from '@/components/dashboard-new-job-order-modal';
import {
  getRequisitionWorkflowTab,
  moveRequestToReview,
  forwardRequestAfterReview,
  submitReviewedForApproval,
  returnRequestForReReview,
  cancelRequestAtReview,
  getJobOrderWorkflowTab,
  moveJobOrderToReview,
  forwardJobOrderAfterReview,
  returnJobOrderForReReview,
  cancelJobOrderAtReview,
  approveJobOrderInSequence,
} from '@/lib/request-signatory-actions';
import { getCurrencySymbol } from '@/lib/currency';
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
import { getDashboardColumns, getDashboardJobOrderColumns, getAssignedRequestsColumns, type DashboardRequestRow, type DashboardJobOrderRow } from "./columns";
import { Reminder, Request, JobOrder, InventoryItem, RequestItem, DocumentReference, Task, AssetReport, User } from "@/lib/types";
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
    const [reviewModalComment, setReviewModalComment] = useState<string>('');
    const [reviewConfirmAction, setReviewConfirmAction] = useState<'approve' | 'review' | null>(null);
    const [isNextEmployeeDialogOpen, setIsNextEmployeeDialogOpen] = useState(false);
    const [pendingReviewSubmission, setPendingReviewSubmission] = useState<{ item: Request | JobOrder; isJobOrder: boolean; comment: string } | null>(null);
    const [nextSequenceUserId, setNextSequenceUserId] = useState<string>('');
    const [isNewRequestModalOpen, setIsNewRequestModalOpen] = useState(false);
    const [isNewJobOrderModalOpen, setIsNewJobOrderModalOpen] = useState(false);
    const [jobOrderDetailsOpen, setJobOrderDetailsOpen] = useState(false);
    const [selectedJobOrderForDetails, setSelectedJobOrderForDetails] = useState<JobOrder | null>(null);
    const [dashboardReviewModal, setDashboardReviewModal] = useState<{ item: Request | JobOrder; isJobOrder: boolean; mode: ReviewModalActionMode } | null>(null);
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

        const assignedJobOrdersList: DashboardRequestRow[] = jobOrders
            .filter(jo => {
                return Array.isArray(jo.assignedToIds) &&
                    jo.assignedToIds.includes(loggedInUser.id) &&
                    jo.workflowStage !== 'approved' &&
                    jo.workflowStage !== 'cancelled';
            })
            .map(jo => ({
                ...jo,
                requester: users.find(u => u.id === jo.createdBy),
                isAssetReport: false,
                isJobOrder: true,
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
            
        return [...purchaseRequests, ...assignedJobOrdersList, ...pendingAssetReports, ...submittedForReview]
            .sort((a, b) => new Date(b.isAssetReport ? (b as AssetReport).requestDate : (b as Request | JobOrder).date).getTime() - new Date(a.isAssetReport ? (a as AssetReport).requestDate : (a as Request | JobOrder).date).getTime());
    }, [loggedInUser, requests, assetReports, jobOrders, users]);

    const myJobOrders = useMemo<DashboardJobOrderRow[]>(() => {
        if (!loggedInUser) return [];
        return jobOrders
            .filter(jo => jo.createdBy === loggedInUser.id)
            .map(jo => ({
                ...jo,
                assignee: { name: jo.approvedById ? (users.find(u => u.id === jo.approvedById)?.name || 'Approved') : 'Pending' },
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, jobOrders, users]);

    const myMaterialRequests = useMemo<DashboardRequestRow[]>(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => {
                // Include requests made for the user, legacy requests created by them, or newly created requests awaiting Move for Review
                if (req.requestedById === loggedInUser.id) return true;
                if (!req.requestedById && req.createdBy === loggedInUser.id) return true;
                if (req.createdBy === loggedInUser.id && getRequisitionWorkflowTab(req) === 'request') return true;
                return false;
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
        setReviewModalComment('');
        setReviewConfirmAction(null);
        setIsReviewDialogOpen(true);
    };

    const handleApprove = async (request: DashboardRequestRow, approvalNote?: string) => {
        if (!loggedInUser) return;
        setIsSubmitting(true);
        try {
            if (request.isAssetReport) {
                // Asset report approval logic doesn't exist yet, handle later
            } else if (request.isJobOrder) {
                await approveJobOrderInSequence({
                    jobOrder: request as JobOrder,
                    actorUser: loggedInUser,
                    approvalNote,
                });
                toast({ title: 'Job Order Approved' });
            } else {
                const req = request as Request;
                const currentLevel = req.currentApprovalLevel ?? 0;
                const nextLevel = currentLevel + 1;
                const cleanNote = (approvalNote || '').trim();

                const newApproval = {
                    userId: loggedInUser.id,
                    userName: `${loggedInUser.name} (Approved)`,
                    date: new Date().toISOString(),
                    ...(cleanNote ? { note: cleanNote } : {}),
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
                    updateData.assignedToIds = [];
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
            setReviewConfirmAction(null);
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
        if (!dashboardReviewModal?.item || !loggedInUser) return;
        const { item, isJobOrder } = dashboardReviewModal;
        const targetUser = selectedUserId ? users.find((u) => u.id === selectedUserId) : undefined;
        try {
            if (isJobOrder) {
                const targetJob = item as JobOrder;
                if (mode === "move_to_review" && targetUser) {
                    await moveJobOrderToReview({
                        jobOrder: targetJob,
                        reviewerUser: targetUser,
                        actorUser: loggedInUser,
                        note,
                    });
                    toast({
                        title: "Moved for Review",
                        description: `Job Order sent to ${targetUser.name}'s Assigned Jobs & Requests for Review & Approval.`,
                    });
                } else if (mode === "return_to_review" && targetUser) {
                    await returnJobOrderForReReview({
                        jobOrder: targetJob,
                        reviewerUser: targetUser,
                        actorUser: loggedInUser,
                        reason: note,
                    });
                    toast({
                        title: "Returned to Review",
                        description: `Job Order sent back to ${targetUser.name}'s Dashboard for re-review.`,
                    });
                } else if (mode === "cancel_request") {
                    await cancelJobOrderAtReview({
                        jobOrder: targetJob,
                        actorUser: loggedInUser,
                        reason: note,
                    });
                    toast({
                        title: "Job Review Cancelled",
                        description: "Removed from active Review queues.",
                        variant: "destructive",
                    });
                }
            } else {
                const targetReq = item as Request;
                if (mode === "move_to_review" && targetUser) {
                    await moveRequestToReview({
                        request: targetReq,
                        reviewerUser: targetUser,
                        actorUser: loggedInUser,
                        note,
                    });
                    toast({
                        title: "Moved for Review",
                        description: `Request sent to ${targetUser.name}'s Assigned Jobs & Requests for Review & Approval.`,
                    });
                } else if (mode === "move_to_approval" && targetUser) {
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
            }
            setIsReviewDialogOpen(false);
        } catch (err: any) {
            toast({
                title: "Action Failed",
                description: err.message || "Could not update workflow.",
                variant: "destructive",
            });
        }
    };

    const handleSubmitReviewAndChooseNext = () => {
        if (!reviewingRequest || reviewingRequest.isAssetReport) return;
        const isJobOrder = Boolean(reviewingRequest.isJobOrder);
        setPendingReviewSubmission({
            item: reviewingRequest as Request | JobOrder,
            isJobOrder,
            comment: reviewModalComment.trim(),
        });
        setNextSequenceUserId('');
        setIsReviewDialogOpen(false);
        setIsNextEmployeeDialogOpen(true);
    };

    const handleConfirmNextSequenceEmployee = async () => {
        if (!pendingReviewSubmission || !nextSequenceUserId || !loggedInUser) return;
        const nextUser = users.find((u) => u.id === nextSequenceUserId);
        if (!nextUser) return;
        setIsSubmitting(true);
        try {
            if (pendingReviewSubmission.isJobOrder) {
                await forwardJobOrderAfterReview({
                    jobOrder: pendingReviewSubmission.item as JobOrder,
                    nextUser,
                    nextAction: 'for_approval',
                    actorUser: loggedInUser,
                    reviewComment: pendingReviewSubmission.comment,
                });
            } else {
                await forwardRequestAfterReview({
                    request: pendingReviewSubmission.item as Request,
                    nextUser,
                    nextAction: 'for_approval',
                    actorUser: loggedInUser,
                    reviewComment: pendingReviewSubmission.comment,
                });
            }
            toast({
                title: "Moved to Next in Sequence",
                description: `Moved to ${nextUser.name}'s Assigned Jobs & Requests for Review & Approval.`,
            });
            setIsNextEmployeeDialogOpen(false);
            setPendingReviewSubmission(null);
            setReviewModalComment('');
        } catch (err: any) {
            toast({
                title: "Failed to Move Item",
                description: err.message || "Could not forward item.",
                variant: "destructive",
            });
        } finally {
            setIsSubmitting(false);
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

    const handleOpenJobOrderDetails = (jo: JobOrder) => {
        setSelectedJobOrderForDetails(jo);
        setJobOrderDetailsOpen(true);
    };

    const assignedRequestsColumns = useMemo(() => getAssignedRequestsColumns(handleOpenReviewDialog, handleAcknowledgeReport, handleOpenResponseDialog, handleApprove, currency), [loggedInUser, currency]);
    const dashboardColumns = useMemo(() => getDashboardColumns(handleOpenRequestDetails, (req) => setDashboardReviewModal({ item: req, isJobOrder: false, mode: "move_to_review" })), [loggedInUser]);
    const dashboardJobOrderColumns = useMemo(() => getDashboardJobOrderColumns(handleOpenJobOrderDetails, (jo) => setDashboardReviewModal({ item: jo, isJobOrder: true, mode: "move_to_review" }), currency), [loggedInUser, currency]);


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
                            <CardDescription>Assigned Jobs &amp; Requests</CardDescription>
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
                 <CardHeader className="flex flex-row items-center justify-between gap-4">
                    <div>
                        <CardTitle>My Request</CardTitle>
                        <CardDescription>
                            Create requests, move new requests for review, and track approval status.
                        </CardDescription>
                    </div>
                    <Button size="sm" onClick={() => setIsNewRequestModalOpen(true)} className="shrink-0">
                        <PlusCircle className="mr-1.5 h-4 w-4" />
                        New Request
                    </Button>
                </CardHeader>
                <CardContent>
                     <DataTable
                        columns={dashboardColumns}
                        data={myMaterialRequests}
                     >
                        <DataTableToolbar
                            filterColumn="jobOrder"
                            statuses={[
                                { value: "Pending", label: "Pending" },
                                { value: "For Review", label: "For Review" },
                                { value: "Approved", label: "Approved" },
                                { value: "Completed", label: "Completed" },
                                { value: "Rejected", label: "Cancelled" },
                            ]}
                        />
                     </DataTable>
                </CardContent>
            </Card>

            <Separator />

            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-4">
                    <div>
                        <CardTitle>Job Orders</CardTitle>
                        <CardDescription>
                            Create new job orders, send them into the review sequence, and track approval status.
                        </CardDescription>
                    </div>
                    <Button size="sm" onClick={() => setIsNewJobOrderModalOpen(true)} className="shrink-0">
                        <PlusCircle className="mr-1.5 h-4 w-4" />
                        New Job
                    </Button>
                </CardHeader>
                <CardContent>
                     <DataTable
                        columns={dashboardJobOrderColumns}
                        data={myJobOrders}
                     >
                        <DataTableToolbar
                            filterColumn="jobOrder"
                            statuses={[
                                { value: "Not Started", label: "Not Started" },
                                { value: "In Progress", label: "In Progress" },
                                { value: "Completed", label: "Completed" },
                                { value: "Billed", label: "Billed" },
                                { value: "Rented Out", label: "Rented Out" },
                            ]}
                        />
                     </DataTable>
                </CardContent>
            </Card>

            <Separator />

            <Card>
                <CardHeader>
                    <CardTitle>Assigned Jobs &amp; Requests for Review &amp; Approval</CardTitle>
                    <CardDescription>
                        Job orders, material requisitions, and asset reports assigned to you for review or final approval.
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
                                { value: "Not Started", label: "Not Started" },
                                { value: "In Progress", label: "In Progress" },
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
            <Dialog open={isReviewDialogOpen} onOpenChange={(open) => { setIsReviewDialogOpen(open); if (!open) setReviewConfirmAction(null); }}>
                 <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{reviewingRequest?.isJobOrder ? "Review Job Order" : "Review Request"}</DialogTitle>
                        <DialogDescription>
                            {reviewingRequest?.isAssetReport 
                                ? `Asset Report #${reviewingRequest?.id.substring(0, 5)}...`
                                : reviewingRequest?.isJobOrder
                                ? `Job Order #${(reviewingRequest as JobOrder).jobOrderNumber || reviewingRequest?.id.substring(0, 5)}`
                                : `Requisition #${(reviewingRequest as Request)?.purchaseOrderNumber || reviewingRequest?.id.substring(0, 5)}`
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
                            ) : reviewingRequest.isJobOrder ? (
                                <>
                                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-800 p-3 text-xs text-blue-950 dark:text-blue-200 space-y-1">
                                        <div className="flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-100">
                                            <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                            <span>Approval vs. Review (Acknowledgement)</span>
                                        </div>
                                        <p className="leading-relaxed">
                                            Select <strong>Approve</strong> only if you are the <strong>Final Authorizer</strong> granting final authorization to conclude this job order. Select <strong>Submit Review</strong> if you are only contributing feedback and <strong>acknowledging awareness</strong> of this job order before moving it to the next person in sequence.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        {(() => {
                                            const jobItem = reviewingRequest as JobOrder;
                                            const stage = getJobOrderWorkflowTab(jobItem);
                                            const creator = users.find((u) => u.id === jobItem.createdBy);
                                            return (
                                                <>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono font-semibold text-xs text-foreground">
                                                            #{jobItem.jobOrderNumber || jobItem.id.substring(0, 8)}
                                                        </span>
                                                        <Badge variant="outline" className="text-xs">
                                                            {stage === 'review' ? 'In Review' : stage === 'pending_approval' ? 'Pending Approval' : jobItem.status}
                                                        </Badge>
                                                        {jobItem.type === 'Rental' && (
                                                            <Badge variant="secondary" className="text-xs">Rental</Badge>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-muted-foreground">
                                                        Customer: <strong className="text-foreground">{jobItem.customerName || 'N/A'}</strong>
                                                        {creator ? ` • Created By: ${creator.name}` : ''}
                                                    </span>
                                                </>
                                            );
                                        })()}
                                    </div>
                                    {(reviewingRequest as JobOrder).returnedForReviewReason && (
                                        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                                            <span className="font-semibold">Returned for Re-Review:</span>{' '}
                                            {(reviewingRequest as JobOrder).returnedForReviewReason}
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <h4 className="font-semibold text-sm">Description</h4>
                                        <p className="text-sm text-muted-foreground">{(reviewingRequest as JobOrder).description || "N/A"}</p>
                                    </div>
                                    {(reviewingRequest as JobOrder).generalRemark && (
                                        <div className="space-y-1">
                                            <h4 className="font-semibold text-sm">General Remark</h4>
                                            <p className="text-xs text-muted-foreground">{(reviewingRequest as JobOrder).generalRemark}</p>
                                        </div>
                                    )}
                                    <Separator />
                                    <div>
                                        <h4 className="font-semibold text-sm mb-2">Job Order Items</h4>
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead className="w-12">S/N</TableHead>
                                                    <TableHead>Description</TableHead>
                                                    <TableHead className="text-right">Qty</TableHead>
                                                    <TableHead className="text-right">Price</TableHead>
                                                    <TableHead className="text-right">Total</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {((reviewingRequest as JobOrder).items || []).map((item, idx) => {
                                                    const jobItem = reviewingRequest as JobOrder;
                                                    const sym = getCurrencySymbol(jobItem.currency || currency);
                                                    const qty = Number(item.quantity) || 0;
                                                    const price = Number(item.price) || 0;
                                                    const days = jobItem.type === 'Rental' ? (item.rentalDays || jobItem.rentalDays || 1) : 1;
                                                    return (
                                                        <TableRow key={item.id || idx}>
                                                            <TableCell className="text-xs">{item.serialNumber || idx + 1}</TableCell>
                                                            <TableCell>{item.description}</TableCell>
                                                            <TableCell className="text-right">{qty}</TableCell>
                                                            <TableCell className="text-right">{sym}{price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                            <TableCell className="text-right font-semibold">{sym}{(qty * price * days).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                            </TableBody>
                                            <TableFooter>
                                                <TableRow>
                                                    <TableCell colSpan={4} className="text-right font-bold">Net Job Total</TableCell>
                                                    <TableCell className="text-right font-bold">
                                                        {getCurrencySymbol((reviewingRequest as JobOrder).currency || currency)}
                                                        {((reviewingRequest as JobOrder).finalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </TableCell>
                                                </TableRow>
                                            </TableFooter>
                                        </Table>
                                    </div>
                                    {((reviewingRequest as JobOrder).approvals || []).length > 0 && (
                                        <>
                                            <Separator />
                                            <div className="space-y-1.5">
                                                <h4 className="font-semibold text-sm">Review &amp; Movement Notes</h4>
                                                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                                                    {((reviewingRequest as JobOrder).approvals || []).map((ap, idx) => (
                                                        <div key={idx} className="rounded border bg-muted/30 p-2 text-xs">
                                                            <div className="flex justify-between gap-2 font-medium text-foreground">
                                                                <span>{ap.userName}</span>
                                                                <span className="text-[10px] text-muted-foreground">
                                                                    {ap.date ? (() => { try { return format(new Date(ap.date), 'MMM d, h:mm a'); } catch { return ''; } })() : ''}
                                                                </span>
                                                            </div>
                                                            {ap.note && <p className="text-muted-foreground mt-0.5 italic">&ldquo;{ap.note}&rdquo;</p>}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                    {(() => {
                                        const jobItem = reviewingRequest as JobOrder;
                                        const allDocs = [
                                            ...(jobItem.customerRequestDocuments || []),
                                            ...(jobItem.poDocuments || []),
                                            ...(jobItem.requestDocuments || []),
                                        ];
                                        if (allDocs.length === 0) return null;
                                        return (
                                            <>
                                                <Separator />
                                                <div className="space-y-1.5">
                                                    <h4 className="font-semibold text-sm">Attached Documents</h4>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {allDocs.map((docRef, idx) => (
                                                            <Button
                                                                key={idx}
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-7 text-xs gap-1"
                                                                onClick={() => handlePreviewDocument(docRef)}
                                                            >
                                                                <Paperclip className="h-3 w-3" />
                                                                <span className="truncate max-w-[180px]">{typeof docRef === 'string' ? (docRef as string).split('/').pop() : docRef.path.split('/').pop()}</span>
                                                            </Button>
                                                        ))}
                                                    </div>
                                                </div>
                                            </>
                                        );
                                    })()}
                                    <Separator />
                                    <div className="space-y-1.5">
                                        <Label htmlFor="dashboard-review-comment" className="text-sm font-semibold">
                                            Your Review / Comment
                                        </Label>
                                        <Textarea
                                            id="dashboard-review-comment"
                                            rows={3}
                                            value={reviewModalComment}
                                            onChange={(e) => setReviewModalComment(e.target.value)}
                                            placeholder="Enter your review notes or observations before forwarding to the next person..."
                                        />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-800 p-3 text-xs text-blue-950 dark:text-blue-200 space-y-1">
                                        <div className="flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-100">
                                            <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                            <span>Approval vs. Review (Acknowledgement)</span>
                                        </div>
                                        <p className="leading-relaxed">
                                            Select <strong>Approve</strong> only if you are the <strong>Final Authorizer</strong> granting final authorization to conclude this request. Select <strong>Submit Review</strong> if you are only contributing feedback and <strong>acknowledging awareness</strong> of this request before moving it to the next person in sequence.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        {(() => {
                                            const reqItem = reviewingRequest as Request;
                                            const stage = getRequisitionWorkflowTab(reqItem);
                                            const requesterPerson = users.find((u) => u.id === reqItem.requestedById);
                                            return (
                                                <>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono font-semibold text-xs text-foreground">
                                                            #{reqItem.purchaseOrderNumber || reqItem.id.substring(0, 8)}
                                                        </span>
                                                        <Badge variant="outline" className="text-xs">
                                                            {stage === 'review' ? 'In Review' : stage === 'pending_approval' ? 'Pending Approval' : 'Request'}
                                                        </Badge>
                                                    </div>
                                                    <span className="text-xs text-muted-foreground">
                                                        Requested By: <strong className="text-foreground">{requesterPerson?.name || 'N/A'}</strong>
                                                        {reqItem.vendorName && reqItem.vendorName !== '—' ? ` • Vendor: ${reqItem.vendorName}` : ''}
                                                    </span>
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
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Item</TableHead>
                                                    <TableHead className="text-right">Qty</TableHead>
                                                    <TableHead className="text-center">UoM</TableHead>
                                                    <TableHead className="text-right">Price</TableHead>
                                                    <TableHead className="text-right">Total</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {(((reviewingRequest as Request).items || [])).map(item => {
                                                    const sym = getCurrencySymbol((reviewingRequest as Request).currency || currency);
                                                    const qty = Number(item.quantity) || 0;
                                                    const price = Number(item.price) || 0;
                                                    return (
                                                        <TableRow key={item.id}>
                                                            <TableCell>{item.name}</TableCell>
                                                            <TableCell className="text-right">{qty}</TableCell>
                                                            <TableCell className="text-center font-mono text-xs">{item.uom || 'EA'}</TableCell>
                                                            <TableCell className="text-right">{sym}{price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                            <TableCell className="text-right font-semibold">{sym}{(qty * price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                            </TableBody>
                                            <TableFooter>
                                                <TableRow>
                                                    <TableCell colSpan={4} className="text-right font-bold">Total Cost</TableCell>
                                                    <TableCell className="text-right font-bold">
                                                        {getCurrencySymbol((reviewingRequest as Request).currency || currency)}
                                                        {((reviewingRequest as Request).totalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </TableCell>
                                                </TableRow>
                                            </TableFooter>
                                        </Table>
                                    </div>
                                    {((reviewingRequest as Request).approvals || []).length > 0 && (
                                        <>
                                            <Separator />
                                            <div className="space-y-1.5">
                                                <h4 className="font-semibold text-sm">Review &amp; Movement Notes</h4>
                                                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                                                    {((reviewingRequest as Request).approvals || []).map((ap, idx) => (
                                                        <div key={idx} className="rounded border bg-muted/30 p-2 text-xs">
                                                            <div className="flex justify-between gap-2 font-medium text-foreground">
                                                                <span>{ap.userName}</span>
                                                                <span className="text-[10px] text-muted-foreground">
                                                                    {ap.date ? (() => { try { return format(new Date(ap.date), 'MMM d, h:mm a'); } catch { return ''; } })() : ''}
                                                                </span>
                                                            </div>
                                                            {ap.note && <p className="text-muted-foreground mt-0.5 italic">&ldquo;{ap.note}&rdquo;</p>}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                    {((reviewingRequest as Request).requestDocuments || []).length > 0 && (
                                        <>
                                            <Separator />
                                            <div className="space-y-1.5">
                                                <h4 className="font-semibold text-sm">Attached Documents</h4>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {((reviewingRequest as Request).requestDocuments || []).map((docRef, idx) => (
                                                        <Button
                                                            key={idx}
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-xs gap-1"
                                                            onClick={() => handlePreviewDocument(docRef)}
                                                        >
                                                            <Paperclip className="h-3 w-3" />
                                                            <span className="truncate max-w-[180px]">{docRef.path.split('/').pop()}</span>
                                                        </Button>
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                    <Separator />
                                    <div className="space-y-1.5">
                                        <Label htmlFor="dashboard-review-comment" className="text-sm font-semibold">
                                            Your Review / Comment
                                        </Label>
                                        <Textarea
                                            id="dashboard-review-comment"
                                            rows={3}
                                            value={reviewModalComment}
                                            onChange={(e) => setReviewModalComment(e.target.value)}
                                            placeholder="Enter your review notes or observations before forwarding to the next person..."
                                        />
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                     <DialogFooter className="gap-2 flex-wrap sm:justify-end">
                        {reviewingRequest && !reviewingRequest.isAssetReport ? (() => {
                            const isJobOrder = Boolean(reviewingRequest.isJobOrder);
                            const stage = isJobOrder
                                ? getJobOrderWorkflowTab(reviewingRequest as JobOrder)
                                : getRequisitionWorkflowTab(reviewingRequest as Request);
                            const targetItem = reviewingRequest as Request | JobOrder;
                            return (
                                <>
                                    <Button
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                        disabled={isSubmitting}
                                        onClick={() => setReviewConfirmAction('approve')}
                                    >
                                        <CheckCircle className="mr-2 h-4 w-4" /> Approve
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        disabled={isSubmitting}
                                        onClick={() => setDashboardReviewModal({ item: targetItem, isJobOrder, mode: "cancel_request" })}
                                    >
                                        <XCircle className="mr-2 h-4 w-4" /> {isJobOrder ? "Cancel Review" : "Cancel Request"}
                                    </Button>
                                    {stage === 'pending_approval' && (
                                        <Button
                                            variant="outline"
                                            className="border-amber-400 text-amber-800 hover:bg-amber-50"
                                            disabled={isSubmitting}
                                            onClick={() => setDashboardReviewModal({ item: targetItem, isJobOrder, mode: "return_to_review" })}
                                        >
                                            <RotateCcw className="mr-2 h-4 w-4 text-amber-600" /> Send Back to Review
                                        </Button>
                                    )}
                                    <Button
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white"
                                        disabled={isSubmitting}
                                        onClick={() => setReviewConfirmAction('review')}
                                    >
                                        <Send className="mr-2 h-4 w-4" /> Submit Review
                                    </Button>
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
                request={dashboardReviewModal?.item || null}
                mode={dashboardReviewModal?.mode || "move_to_approval"}
                users={users}
                loggedInUser={loggedInUser}
                onConfirm={handleConfirmDashboardReviewAction}
            />

            <Dialog
                open={Boolean(reviewConfirmAction)}
                onOpenChange={(open) => {
                    if (!open && !isSubmitting) {
                        setReviewConfirmAction(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-[480px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {reviewConfirmAction === 'approve' ? (
                                <>
                                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                                    Confirm Final Authorization (Approve)
                                </>
                            ) : (
                                <>
                                    <Info className="h-5 w-5 text-indigo-600" />
                                    Confirm Review &amp; Acknowledgement
                                </>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {reviewConfirmAction === 'approve'
                                ? "Approval is strictly for the Final Authorizer and completes the approval process."
                                : "Submitting a review records your contribution and acknowledges awareness before forwarding."
                            }
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                        <div className="rounded-lg border border-blue-200 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-800 p-3 text-blue-950 dark:text-blue-200 leading-relaxed">
                            <strong>Reminder:</strong> Choosing <strong>Approve</strong> means you are the <strong>Final Authorizer</strong> granting final authorization on this request (ending the sequence). Choosing <strong>Submit Review</strong> only contributes feedback and <strong>acknowledges awareness</strong> of the request.
                        </div>
                        <p className="text-sm font-medium text-foreground">
                            {reviewConfirmAction === 'approve'
                                ? "Are you confirming that you are the Final Authorizer for this request and wish to grant final approval?"
                                : "Are you confirming that you are acknowledging awareness of this request and wish to proceed to select the next employee?"
                            }
                        </p>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() => setReviewConfirmAction(null)}
                        >
                            Go Back
                        </Button>
                        {reviewConfirmAction === 'approve' ? (
                            <Button
                                type="button"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                disabled={isSubmitting}
                                onClick={() => {
                                    if (reviewingRequest) {
                                        void handleApprove(reviewingRequest, reviewModalComment);
                                    }
                                }}
                            >
                                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Yes, Confirm Final Approval
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                                disabled={isSubmitting}
                                onClick={() => {
                                    setReviewConfirmAction(null);
                                    handleSubmitReviewAndChooseNext();
                                }}
                            >
                                Yes, Acknowledge &amp; Continue
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={isNextEmployeeDialogOpen}
                onOpenChange={(open) => {
                    if (!open && !isSubmitting) {
                        setIsNextEmployeeDialogOpen(false);
                        setPendingReviewSubmission(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-[460px]">
                    <DialogHeader>
                        <DialogTitle>Select Next Person in Sequence</DialogTitle>
                        <DialogDescription>
                            Choose who this reviewed request should move to next (for another review or final approval).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        {pendingReviewSubmission?.comment && (
                            <div className="rounded border bg-muted/40 p-2.5 text-xs">
                                <span className="font-semibold text-foreground block mb-0.5">Your Review Comment:</span>
                                <p className="text-muted-foreground italic">&ldquo;{pendingReviewSubmission.comment}&rdquo;</p>
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label>Move To (Employee) *</Label>
                            <Select value={nextSequenceUserId} onValueChange={setNextSequenceUserId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select an employee..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {users
                                        .filter((u) => u.id !== loggedInUser?.id)
                                        .map((u) => (
                                            <SelectItem key={u.id} value={u.id}>
                                                {u.name} {u.department ? `(${u.department})` : ''}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setIsNextEmployeeDialogOpen(false);
                                setIsReviewDialogOpen(true);
                            }}
                            disabled={isSubmitting}
                        >
                            Back to Review
                        </Button>
                        <Button
                            type="button"
                            onClick={handleConfirmNextSequenceEmployee}
                            disabled={!nextSequenceUserId || isSubmitting}
                        >
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Send to Selected Employee
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <DashboardNewRequestModal
                isOpen={isNewRequestModalOpen}
                onClose={() => setIsNewRequestModalOpen(false)}
            />

            <DashboardNewJobOrderModal
                isOpen={isNewJobOrderModalOpen}
                onClose={() => setIsNewJobOrderModalOpen(false)}
            />

            <Dialog open={jobOrderDetailsOpen} onOpenChange={setJobOrderDetailsOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Job Order Details #{selectedJobOrderForDetails?.jobOrderNumber}</DialogTitle>
                        <DialogDescription>
                            Customer: {selectedJobOrderForDetails?.customerName || 'N/A'} •{' '}
                            {selectedJobOrderForDetails?.date ? format(new Date(selectedJobOrderForDetails.date), 'MMM d, yyyy') : ''}
                        </DialogDescription>
                    </DialogHeader>
                    {selectedJobOrderForDetails && (
                        <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                            <p className="text-sm text-muted-foreground">{selectedJobOrderForDetails.description || "No description provided."}</p>
                            {selectedJobOrderForDetails.generalRemark && (
                                <p className="text-xs text-muted-foreground italic">Remark: {selectedJobOrderForDetails.generalRemark}</p>
                            )}
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-12">S/N</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead className="text-right">Qty</TableHead>
                                        <TableHead className="text-right">Price</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {(selectedJobOrderForDetails.items || []).map((item, idx) => {
                                        const sym = getCurrencySymbol(selectedJobOrderForDetails.currency || currency);
                                        const qty = Number(item.quantity) || 0;
                                        const price = Number(item.price) || 0;
                                        const days = selectedJobOrderForDetails.type === 'Rental' ? (item.rentalDays || selectedJobOrderForDetails.rentalDays || 1) : 1;
                                        return (
                                            <TableRow key={item.id || idx}>
                                                <TableCell className="text-xs">{item.serialNumber || idx + 1}</TableCell>
                                                <TableCell className="font-medium">{item.description}</TableCell>
                                                <TableCell className="text-right">{qty}</TableCell>
                                                <TableCell className="text-right">{sym}{price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                <TableCell className="text-right font-semibold">{sym}{(qty * price * days).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                                <TableFooter>
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-right font-bold">Net Job Total</TableCell>
                                        <TableCell className="text-right font-bold">
                                            {getCurrencySymbol(selectedJobOrderForDetails.currency || currency)}
                                            {(selectedJobOrderForDetails.finalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
                            {(selectedJobOrderForDetails.approvals || []).length > 0 && (
                                <div className="space-y-1.5">
                                    <h4 className="font-semibold text-sm">Review Trail</h4>
                                    <div className="space-y-1.5">
                                        {(selectedJobOrderForDetails.approvals || []).map((ap, idx) => (
                                            <div key={idx} className="rounded border bg-muted/30 p-2 text-xs">
                                                <div className="flex justify-between font-medium">
                                                    <span>{ap.userName}</span>
                                                    <span className="text-[10px] text-muted-foreground">
                                                        {ap.date ? (() => { try { return format(new Date(ap.date), 'MMM d, h:mm a'); } catch { return ''; } })() : ''}
                                                    </span>
                                                </div>
                                                {ap.note && <p className="text-muted-foreground mt-0.5 italic">&ldquo;{ap.note}&rdquo;</p>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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
    

    


    

    


