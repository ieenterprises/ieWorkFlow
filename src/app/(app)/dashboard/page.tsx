
"use client";

import { useMemo, useState } from 'react';
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, X, CheckCircle, ArrowRightLeft, PlusCircle, Trash2, ExternalLink, Edit2, FileText, Edit, Eye } from 'lucide-react';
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
import { doc, updateDoc, deleteDoc, runTransaction, collection, query, where, getDocs, limit, Transaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getPublicUrl } from '@/lib/firebase-storage';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getDashboardColumns, getAssignedRequestsColumns, type DashboardRequestRow } from "./columns";
import { Reminder, Request, InventoryItem, RequestItem } from "@/lib/types";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";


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
        deleteReminder 
    } = useSettings();
    const { toast } = useToast();
    
    const [isReminderDialogOpen, setIsReminderDialogOpen] = useState(false);
    const [editingReminder, setEditingReminder] = useState<Partial<Reminder> | null>(null);
    const [isReminderPreview, setIsReminderPreview] = useState(false);

    const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
    const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);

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

    const assignedRequests = useMemo<DashboardRequestRow[]>(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => req.assignedToIds?.includes(loggedInUser.id) && (req.status === 'Pending' || req.status === 'For Review'))
            .map(req => ({
                ...req,
                jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                requester: users.find(u => u.id === req.requestedById),
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, requests, jobOrders, users]);

    const myMaterialRequests = useMemo<DashboardRequestRow[]>(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => req.requestedById === loggedInUser.id && (req.status === 'Approved' || req.status === 'Completed'))
            .map(req => {
                const assigneeNames = (req.assignedToIds || [])
                    .map(id => users.find(u => u.id === id)?.name)
                    .filter(Boolean)
                    .join(', ');

                return {
                    ...req,
                    jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                    assignee: { name: assigneeNames || 'N/A' },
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

    const handleApprove = async (requestId: string) => {
        try {
            await updateDoc(doc(db, 'requests', requestId), { status: 'Approved' });
            toast({ title: 'Request Approved' });
        } catch (error: any) {
            toast({ title: 'Error approving request', description: error.message, variant: 'destructive' });
        }
    };
    
    const handleReject = async (requestId: string) => {
         try {
            await deleteDoc(doc(db, 'requests', requestId));
            toast({ title: 'Request Rejected & Deleted', variant: 'destructive' });
        } catch (error: any) {
            toast({ title: 'Error rejecting request', description: error.message, variant: 'destructive' });
        }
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
                transaction.update(requestRef, {
                    items: updatedItems,
                    status: newStatus,
                });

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
            toast({ title: "Error saving reminder", description: error.message, variant: "destructive" });
        }
    };

    const handleDeleteReminder = async (id: string) => {
        try {
            await deleteReminder(id);
            toast({ title: "Reminder Deleted", variant: "destructive" });
        } catch (error: any) {
            toast({ title: "Error deleting reminder", description: error.message, variant: "destructive" });
        }
    };

    const handleCompleteReminder = async (reminder: Reminder) => {
        try {
            await deleteReminder(reminder.id);
            toast({ title: `Reminder Completed` });
        } catch (error: any) {
            toast({ title: "Error completing reminder", description: error.message, variant: "destructive" });
        }
    };

    const handlePreviewInvoice = async (request: Request) => {
        if (!request.requestDocuments || request.requestDocuments.length === 0 || !loggedInUser?.businessId) {
            toast({ variant: 'destructive', title: 'No Invoice Found', description: 'This request does not have any documents attached.' });
            return;
        }
        // Assuming the first document is the invoice
        const invoiceDoc = request.requestDocuments[0];
        const invoicePath = typeof invoiceDoc === 'string' ? invoiceDoc : invoiceDoc.path;

        try {
            const url = await getPublicUrl(loggedInUser.businessId, invoicePath);
            const extension = invoicePath.split('.').pop()?.toLowerCase();
            let fileType = 'application/octet-stream'; // default
            if (extension === 'pdf') fileType = 'application/pdf';
            else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
            else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
            
            setPreviewFile({
                url,
                name: invoicePath.split('/').pop() || 'Invoice',
                type: fileType, 
            });
            setIsPreviewDialogOpen(true);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Loading Invoice', description: error.message });
        }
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
                            <Button size="sm" variant="outline" onClick={() => handleCompleteReminder(reminder)}>
                                <Check className="mr-2 h-4 w-4" /> Treated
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

    const assignedRequestsColumns = useMemo(() => getAssignedRequestsColumns(handleApprove, handleReject, handlePreviewInvoice), []);
    const dashboardColumns = useMemo(() => getDashboardColumns(handleOpenRequestDetails), []);


    if (!loggedInUser) {
        return <p>Loading user data...</p>;
    }

    return (
        <div className="space-y-8">
            <div className="flex justify-between items-start">
                <PageHeader 
                    title={`Welcome back, ${loggedInUser.name}!`}
                    description="Here's a quick overview of your assigned tasks and notifications."
                />
                <div className="flex gap-2">
                    <Button onClick={() => handleOpenReminderDialog(null)} variant="outline"><PlusCircle className="mr-2 h-4 w-4" /> New Reminder</Button>
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <Button variant="outline"><ArrowRightLeft className="mr-2 h-4 w-4" /> Switch User</Button>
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
            </div>
            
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
                        These are material and service requests assigned to you for approval or processing.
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

             {/* Preview Invoice Dialog */}
            <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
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
                                <Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>Close</Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
            
            <Dialog open={requestDetailsOpen} onOpenChange={setRequestDetailsOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Request Details</DialogTitle>
                        <DialogDescription>
                            From {selectedRequest?.requester?.name} on {selectedRequest ? format(new Date(selectedRequest.date), 'MMM d, yyyy') : ''}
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
        </div>
    );
}
