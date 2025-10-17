

"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage, Complaint } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Paperclip, Link as LinkIcon, Loader2, FolderOpen, FileText, DollarSign, Edit2, MoreHorizontal, CheckCircle, UploadCloud, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPublicUrl, uploadFile } from "@/lib/firebase-storage";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { doc, updateDoc, runTransaction, collection, query, where, getDocs, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";


export default function WorkFlowPage() {
    const { jobOrders, loggedInUser, requests, users, currency, workshopStages, workshopSettings, setJobOrders, complaints, updateComplaint } = useSettings();
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    const router = useRouter();
    const { toast } = useToast();

    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    
    const [itemUsageOpen, setItemUsageOpen] = useState(false);
    const [editingRequestItem, setEditingRequestItem] = useState<RequestItem | null>(null);
    const [utilizedQuantity, setUtilizedQuantity] = useState<number>(0);

    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [selectedJobForUpload, setSelectedJobForUpload] = useState<JobOrder | null>(null);
    const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [currentFileIndex, setCurrentFileIndex] = useState(0);
    const [isUploading, setIsUploading] = useState(false);


    const canUpdateUsageUnlimitedly = useMemo(() => {
        if (!loggedInUser) return false;
        const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
        return privilegedRoles.includes(loggedInUser.department);
    }, [loggedInUser]);

    const inProgressJobs = useMemo(() => {
        return jobOrders
            .filter(jo => jo.status === 'In Progress')
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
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
                (req.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: `Request #${req.id.substring(0, 5)}...`, jobOrderId: job.id }))
            );

            const allDocuments = [...jobDocuments, ...requestDocuments].filter(doc => !doc.isPrivate);
            
            const jobComplaints = complaints.filter(c => c.jobOrderId === job.id)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            return {
                ...job,
                requests: jobRequests,
                documents: allDocuments,
                complaints: jobComplaints,
            };
        });
    }, [inProgressJobs, requests, users, complaints]);
    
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
    
    const navigateToJobOrderFolder = (job: JobOrder) => {
        if (!job.customerName || !job.jobOrderNumber) return;
        const path = `${job.customerName}/${job.jobOrderNumber}`;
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
    
                const newTotalCost = updatedItems.reduce((acc, item) => {
                    const quantityToUse = item.utilizedQuantity !== undefined ? item.utilizedQuantity : item.quantity;
                    return acc + (item.price * quantityToUse);
                }, 0);
    
                transaction.update(requestRef, { items: updatedItems, totalCost: newTotalCost });
    
                // If the requisition was completed, retroactively adjust inventory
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
        
        // Optimistically update local state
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

    const handleCompleteJob = async (jobId: string) => {
        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, {
            status: 'Completed'
        });
        toast({ title: "Job Completed", description: "The job status has been updated." });
    };

    const handleOpenUploadDialog = (job: JobOrder) => {
        setSelectedJobForUpload(job);
        setUploadFiles(null);
        setIsUploading(false);
        setUploadProgress(0);
        setIsUploadDialogOpen(true);
    };

    const handleUploadFiles = async () => {
        if (!uploadFiles || uploadFiles.length === 0 || !loggedInUser?.businessId || !selectedJobForUpload) return;

        setIsUploading(true);
        setCurrentFileIndex(0);

        const job = selectedJobForUpload;
        const folderPath = `${job.customerName}/${job.jobOrderNumber}`;
        let uploadedPaths: DocumentReference[] = [];

        for (let i = 0; i < uploadFiles.length; i++) {
            const file = uploadFiles[i];
            setCurrentFileIndex(i);
            setUploadProgress(0);
            try {
                const filePath = `${folderPath}/${file.name}`;
                await uploadFile(
                    loggedInUser.businessId,
                    folderPath,
                    file,
                    (progress) => setUploadProgress(progress)
                );
                uploadedPaths.push({ path: filePath, isPrivate: false });
                toast({ title: `File ${i + 1}/${uploadFiles.length} uploaded` });
            } catch (err: any) {
                toast({ variant: 'destructive', title: `Error uploading ${file.name}`, description: err.message });
            }
        }
        
        // Update the job order document in Firestore
        const updatedDocs = [...(job.requestDocuments || []), ...uploadedPaths];
        await updateDoc(doc(db, 'job_orders', job.id), { requestDocuments: updatedDocs });
        
        // Optimistically update local state to reflect the change immediately
        setJobOrders(prev => prev.map(jo => jo.id === job.id ? { ...jo, requestDocuments: updatedDocs } : jo));

        setIsUploading(false);
        setUploadFiles(null);
        setIsUploadDialogOpen(false);
        setSelectedJobForUpload(null);
        toast({ title: 'Upload Complete', description: 'All files have been added to the job order.' });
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
                        return (
                            <Card key={job.id}>
                                <CardHeader>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <CardTitle>Job Order #{job.jobOrderNumber}</CardTitle>
                                            <CardDescription>For {job.customerName}</CardDescription>
                                            {job.deadline && (
                                                <p className="text-sm text-muted-foreground mt-1">
                                                    Deadline: {format(new Date(job.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNow(new Date(job.deadline), { addSuffix: true })})
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {allItemsIndividuallyCompleted && (
                                                <Button onClick={() => handleCompleteJob(job.id)}>
                                                    <CheckCircle className="mr-2 h-4 w-4" /> Complete Job
                                                </Button>
                                            )}
                                            <Button variant="outline" size="sm" onClick={() => handleOpenUploadDialog(job)}>
                                                <UploadCloud className="mr-2 h-4 w-4" /> Upload Document
                                            </Button>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent>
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
                                                <p className="text-sm text-muted-foreground text-center pt-4">No requests for this job.</p>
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
                                                <p className="text-sm text-muted-foreground text-center pt-4">No public documents for this job.</p>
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

             {/* Upload Document Dialog */}
            <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Upload Document</DialogTitle>
                        <DialogDescription>Select files to upload for Job Order #{selectedJobForUpload?.jobOrderNumber}.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <Label htmlFor="file-upload-dialog">Files</Label>
                        <Input id="file-upload-dialog" type="file" multiple onChange={(e) => setUploadFiles(e.target.files)} />
                        {isUploading && uploadFiles && (
                            <div className="space-y-2">
                                <p className="text-sm text-muted-foreground">Uploading file {currentFileIndex + 1} of {uploadFiles.length}: "{uploadFiles[currentFileIndex].name}"</p>
                                <Progress value={uploadProgress} />
                            </div>
                        )}
                        {uploadFiles && Array.from(uploadFiles).length > 0 && !isUploading && (
                            <div className="space-y-2 text-sm text-muted-foreground">
                                <p>Selected files:</p>
                                <ul className="list-disc pl-5">
                                    {Array.from(uploadFiles).map(file => <li key={file.name} className="truncate">{file.name}</li>)}
                                </ul>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleUploadFiles} disabled={!uploadFiles || isUploading}>
                            {isUploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Uploading...</>) : 'Upload'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
