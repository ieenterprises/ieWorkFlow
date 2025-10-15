

"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Paperclip, Link as LinkIcon, Loader2, FolderOpen, FileText, DollarSign, Edit2, MoreHorizontal, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPublicUrl } from "@/lib/firebase-storage";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { doc, updateDoc, runTransaction, collection, query, where, getDocs, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";


export default function WorkFlowPage() {
    const { jobOrders, loggedInUser, requests, users, currency, workshopStages, workshopSettings } = useSettings();
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    const router = useRouter();
    const { toast } = useToast();

    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    
    const [itemUsageOpen, setItemUsageOpen] = useState(false);
    const [editingRequestItem, setEditingRequestItem] = useState<RequestItem | null>(null);
    const [utilizedQuantity, setUtilizedQuantity] = useState<number>(0);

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
            
            return {
                ...job,
                requests: jobRequests,
                documents: allDocuments
            };
        });
    }, [inProgressJobs, requests, users]);
    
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
    
    const handleStageToggle = async (jobId: string, stageId: string, isChecked: boolean) => {
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) return;
    
        const currentCompleted = job.completedStages || [];
        const newCompletedStages = isChecked
            ? [...currentCompleted, stageId]
            : currentCompleted.filter(id => id !== stageId);
            
        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, {
            completedStages: newCompletedStages,
        });
    };
    
    const handleCompleteJob = async (jobId: string) => {
        const jobRef = doc(db, 'job_orders', jobId);
        await updateDoc(jobRef, {
            status: 'Completed'
        });
        toast({ title: "Job Completed", description: "The job status has been updated." });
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
                        const allStagesCompleted = sortedWorkshopStages.length > 0 && (job.completedStages?.length || 0) === sortedWorkshopStages.length;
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
                                            {allStagesCompleted && (
                                                <Button onClick={() => handleCompleteJob(job.id)}>
                                                    <CheckCircle className="mr-2 h-4 w-4" /> Mark as Completed
                                                </Button>
                                            )}
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon"><MoreHorizontal /></Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent>
                                                    <DropdownMenuItem onSelect={() => navigateToJobOrderFolder(job)}>
                                                        <FolderOpen className="mr-2 h-4 w-4" /> View All Files
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="mb-6">
                                        <h3 className="text-lg font-semibold mb-3">WorkFlow Status</h3>
                                        <div className="flex flex-wrap items-center gap-4 sm:gap-8 p-4 border rounded-lg">
                                            {sortedWorkshopStages.map((stage, index) => (
                                                <div key={stage.id} className="flex items-center space-x-2">
                                                    <Checkbox
                                                        id={`${job.id}-${stage.id}`}
                                                        checked={(job.completedStages || []).includes(stage.id)}
                                                        onCheckedChange={(checked) => handleStageToggle(job.id, stage.id, !!checked)}
                                                    />
                                                    <label
                                                        htmlFor={`${job.id}-${stage.id}`}
                                                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                                    >
                                                        {stage.name}
                                                    </label>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    
                                    <Separator className="my-6" />

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-lg font-semibold mb-4">Items</h3>
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="w-16">S/N</TableHead>
                                                        <TableHead>Equipment Description</TableHead>
                                                        <TableHead className="text-center">Qty</TableHead>
                                                        <TableHead>Status</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {job.items.length > 0 ? job.items.map(item => (
                                                        <TableRow key={item.id}>
                                                            <TableCell>{item.serialNumber}</TableCell>
                                                            <TableCell className="font-medium">{item.description}</TableCell>
                                                            <TableCell className="text-center">{item.quantity}</TableCell>
                                                            <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                                                        </TableRow>
                                                    )) : (
                                                        <TableRow><TableCell colSpan={4} className="h-24 text-center">No items for this job.</TableCell></TableRow>
                                                    )}
                                                </TableBody>
                                            </Table>
                                        </div>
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
        </div>
    );
}
