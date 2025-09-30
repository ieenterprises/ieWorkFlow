

"use client";

import { useState, useMemo, useCallback } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Printer, Eye, Truck, CheckCircle, UploadCloud, Loader2, Link as LinkIcon, Paperclip, FolderOpen } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { collection, addDoc, updateDoc, deleteDoc, doc, arrayUnion } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { Progress } from "@/components/ui/progress";
import Link from "next/link";
import { useRouter } from "next/navigation";


const uid = () => `item_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_JOB_ORDER: Partial<JobOrder> = {
    jobOrderNumber: '',
    customerId: '',
    customerName: '',
    date: new Date().toISOString(),
    status: 'Not Started',
    items: [],
    requestDocuments: [],
};

const EMPTY_JOB_ORDER_ITEM: JobOrderItem = {
    id: uid(),
    serialNumber: '1',
    description: '',
    quantity: 1,
    status: 'Pending',
};

const JobStatusBadge = ({ status }: { status: JobOrder['status'] }) => {
    const variants: Record<JobOrder['status'], { variant: "default" | "secondary" | "outline" | "destructive", icon: React.ElementType, label: string }> = {
        'Not Started': { variant: 'outline', icon: Eye, label: 'Not Started' },
        'In Progress': { variant: 'secondary', icon: Truck, label: 'In Progress' },
        'Completed': { variant: 'default', icon: CheckCircle, label: 'Completed' },
        'Billed': { variant: 'default', icon: CheckCircle, label: 'Billed' },
    };
    const { variant, icon: Icon, label } = variants[status] || variants['Not Started'];
    return <Badge variant={variant} className="flex items-center gap-1.5"><Icon className="h-3 w-3" /> {label}</Badge>;
};

export default function JobOrdersPage() {
    const { jobOrders, customers, loggedInUser } = useSettings();
    const [selectedJobOrder, setSelectedJobOrder] = useState<JobOrder | null>(null);
    const [isJobOrderDialogOpen, setIsJobOrderDialogOpen] = useState(false);
    const [editingJobOrder, setEditingJobOrder] = useState<Partial<JobOrder> | null>(null);

    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<JobOrderItem | null>(null);

    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [uploadFileObj, setUploadFileObj] = useState<File | null>(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);

    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});

    const { toast } = useToast();
    const router = useRouter();


    const sortedJobOrders = useMemo(() => {
        return [...jobOrders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [jobOrders]);

    const handleSelectJobOrder = async (jobOrder: JobOrder) => {
        setSelectedJobOrder(jobOrder);
        if (jobOrder.requestDocuments && loggedInUser?.businessId) {
            const urls: Record<string, string> = {};
            for (const docPath of jobOrder.requestDocuments) {
                try {
                    const url = await getPublicUrl(loggedInUser.businessId, docPath);
                    urls[docPath] = url;
                } catch (e) {
                    console.error("Could not get document URL", e);
                }
            }
            setDocumentUrls(urls);
        } else {
            setDocumentUrls({});
        }
    };

    const handleAddNewJobOrder = () => {
        const nextJobOrderNumber = `2024-${(jobOrders.length + 1).toString().padStart(3, '0')}`;
        setEditingJobOrder({ ...EMPTY_JOB_ORDER, jobOrderNumber: nextJobOrderNumber });
        setIsJobOrderDialogOpen(true);
    };

    const handleSaveJobOrder = async () => {
        if (!editingJobOrder || !loggedInUser?.businessId) return;
    
        const customer = customers.find(c => c.id === editingJobOrder.customerId);
        
        if (!customer) {
            toast({ title: "Customer not found", variant: "destructive" });
            return;
        }

        const jobOrderData: Omit<JobOrder, 'id'> = {
            jobOrderNumber: editingJobOrder.jobOrderNumber || '',
            customerId: customer.id,
            customerName: customer.name,
            date: editingJobOrder.date || new Date().toISOString(),
            status: editingJobOrder.status || 'Not Started',
            items: editingJobOrder.items || [],
            businessId: loggedInUser.businessId,
            requestDocuments: editingJobOrder.requestDocuments || [],
        };
    
        try {
            if (editingJobOrder.id) {
                // Update existing
                await updateDoc(doc(db, 'job_orders', editingJobOrder.id), jobOrderData as any);
                toast({ title: "Job Order Updated" });
            } else {
                // Create new
                const newDoc = await addDoc(collection(db, 'job_orders'), jobOrderData);
                const folderPath = `job_orders/${newDoc.id}/`;
                await updateDoc(doc(db, 'job_orders', newDoc.id), { requestDocuments: [] });
            }
            setIsJobOrderDialogOpen(false);
            setEditingJobOrder(null);
        } catch (error: any) {
            toast({ title: "Error saving Job Order", description: error.message, variant: "destructive" });
        }
    };

    const handleDeleteJobOrder = async (jobOrderId: string) => {
        try {
            await deleteDoc(doc(db, 'job_orders', jobOrderId));
            toast({ title: "Job Order Deleted", variant: "destructive" });
            if (selectedJobOrder?.id === jobOrderId) {
                setSelectedJobOrder(null);
            }
        } catch (error: any) {
            toast({ title: "Error deleting Job Order", description: error.message, variant: "destructive" });
        }
    };
    
    // Item handlers
    const handleOpenItemDialog = (item: JobOrderItem | null) => {
        setEditingItem(item ? { ...item } : { ...EMPTY_JOB_ORDER_ITEM, id: uid(), serialNumber: ((selectedJobOrder?.items.length || 0) + 1).toString() });
        setIsItemDialogOpen(true);
    }

    const handleSaveItem = async () => {
        if (!editingItem || !selectedJobOrder?.id || !loggedInUser?.businessId) return;

        const jobOrderRef = doc(db, 'job_orders', selectedJobOrder.id);
        const existingItemIndex = selectedJobOrder.items.findIndex(i => i.id === editingItem.id);
        let newItems = [...selectedJobOrder.items];

        if (existingItemIndex > -1) {
            newItems[existingItemIndex] = editingItem;
        } else {
            newItems.push(editingItem);
        }

        try {
            await updateDoc(jobOrderRef, { items: newItems });
            toast({ title: `Job Item ${existingItemIndex > -1 ? 'Updated' : 'Added'}` });
            setIsItemDialogOpen(false);
            setEditingItem(null);
        } catch (error: any) {
            toast({ title: "Error saving item", description: error.message, variant: "destructive" });
        }
    }

    const handleDeleteItem = async (itemId: string) => {
        if (!selectedJobOrder?.id) return;
        const newItems = selectedJobOrder.items.filter(i => i.id !== itemId);
        try {
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), { items: newItems });
            toast({ title: "Item Deleted", variant: "destructive" });
        } catch (error: any) {
            toast({ title: "Error deleting item", description: error.message, variant: "destructive" });
        }
    }

    const handleUploadFile = async () => {
        if (!uploadFileObj || !loggedInUser?.businessId || !selectedJobOrder?.id) return;
        setIsUploading(true);
        setUploadProgress(0);
        const folderPath = `job_orders/${selectedJobOrder.id}`;
        const filePath = `${folderPath}/${uploadFileObj.name}`;

        try {
            await uploadFile(
                loggedInUser.businessId,
                folderPath,
                uploadFileObj,
                (progress) => setUploadProgress(progress)
            );

            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), {
                requestDocuments: arrayUnion(filePath)
            });

            toast({ title: 'File uploaded', description: `Successfully uploaded "${uploadFileObj.name}".` });
            setUploadFileObj(null);
            setIsUploadDialogOpen(false);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error uploading file', description: err.message });
        } finally {
            setIsUploading(false);
        }
    };
    
    const navigateToJobOrderFolder = () => {
        if (!selectedJobOrder) return;
        const path = `job_orders/${selectedJobOrder.id}`;
        // This is a bit of a hack to navigate and set the path.
        // A more robust solution might use a shared state or URL query params.
        router.push(`/file-manager?path=${encodeURIComponent(path)}`);
    };


    return (
        <div className="flex h-full">
            {/* Master View */}
            <Card className="w-1/3 h-full flex flex-col">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>Job Orders</CardTitle>
                        <CardDescription>All jobs for your company.</CardDescription>
                    </div>
                    <Button size="sm" onClick={handleAddNewJobOrder}><PlusCircle className="mr-2 h-4 w-4" /> New Job</Button>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto p-0">
                    <div className="divide-y">
                        {sortedJobOrders.map(job => (
                            <button key={job.id} onClick={() => handleSelectJobOrder(job)} className={`w-full text-left p-4 hover:bg-accent/50 ${selectedJobOrder?.id === job.id ? 'bg-accent/80' : ''}`}>
                                <div className="flex justify-between items-start">
                                    <div className="font-semibold">{job.customerName}</div>
                                    <div className="text-xs text-muted-foreground">{format(new Date(job.date), 'MMM d, yyyy')}</div>
                                </div>
                                <div className="flex justify-between items-center mt-1">
                                    <div className="text-sm text-muted-foreground">#{job.jobOrderNumber}</div>
                                    <JobStatusBadge status={job.status} />
                                </div>
                            </button>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Detail View */}
            <div className="w-2/3 h-full p-6">
                {selectedJobOrder ? (
                    <Card className="h-full flex flex-col">
                        <CardHeader>
                            <div className="flex justify-between items-start">
                                <div>
                                    <CardTitle className="text-2xl">Job Order #{selectedJobOrder.jobOrderNumber}</CardTitle>
                                    <CardDescription>For {selectedJobOrder.customerName} on {format(new Date(selectedJobOrder.date), 'MMMM dd, yyyy')}</CardDescription>
                                </div>
                                <div className="flex items-center gap-2">
                                     <JobStatusBadge status={selectedJobOrder.status} />
                                     <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon"><MoreHorizontal /></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            <DropdownMenuItem onSelect={() => { setEditingJobOrder(selectedJobOrder); setIsJobOrderDialogOpen(true); }}>
                                                <Edit className="mr-2 h-4 w-4" /> Edit Details
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setIsUploadDialogOpen(true)}>
                                                <UploadCloud className="mr-2 h-4 w-4" /> Upload Request
                                            </DropdownMenuItem>
                                             <DropdownMenuItem onSelect={navigateToJobOrderFolder}>
                                                <FolderOpen className="mr-2 h-4 w-4" /> View Files
                                            </DropdownMenuItem>
                                            <DropdownMenuItem>
                                                <Printer className="mr-2 h-4 w-4" /> Print
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteJobOrder(selectedJobOrder.id)}>
                                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="flex-1 overflow-auto">
                             <div className="flex justify-between items-center mb-4">
                                <h3 className="text-lg font-semibold">Items to Fabricate</h3>
                                <Button size="sm" variant="outline" onClick={() => handleOpenItemDialog(null)}>
                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                </Button>
                            </div>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-16">S/N</TableHead>
                                        <TableHead>Equipment Description</TableHead>
                                        <TableHead className="text-center">Qty</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {selectedJobOrder.items.length > 0 ? selectedJobOrder.items.map(item => (
                                        <TableRow key={item.id}>
                                            <TableCell>{item.serialNumber}</TableCell>
                                            <TableCell className="font-medium">{item.description}</TableCell>
                                            <TableCell className="text-center">{item.quantity}</TableCell>
                                            <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" onClick={() => handleDeleteItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={5} className="h-24 text-center">No items added yet.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                            {selectedJobOrder.requestDocuments && selectedJobOrder.requestDocuments.length > 0 && (
                                <div className="mt-6">
                                    <h3 className="text-lg font-semibold mb-2">Request Documents</h3>
                                    <div className="space-y-2">
                                        {selectedJobOrder.requestDocuments.map(docPath => (
                                            <div key={docPath} className="flex items-center justify-between p-2 border rounded-md">
                                                <div className="flex items-center gap-2 text-sm">
                                                   <Paperclip className="h-4 w-4 text-muted-foreground" />
                                                   <span>{docPath.split('/').pop()}</span>
                                                </div>
                                                {documentUrls[docPath] ? (
                                                    <Button variant="ghost" size="sm" asChild>
                                                        <a href={documentUrls[docPath]} target="_blank" rel="noopener noreferrer"><LinkIcon className="mr-2 h-4 w-4" /> View</a>
                                                    </Button>
                                                ) : <Loader2 className="h-4 w-4 animate-spin"/>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                        <p>Select a job order to view its details.</p>
                    </div>
                )}
            </div>

            {/* New/Edit Job Order Dialog */}
            <Dialog open={isJobOrderDialogOpen} onOpenChange={setIsJobOrderDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingJobOrder?.id ? "Edit Job Order" : "Create New Job Order"}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="job-number" className="text-right">Job #</Label>
                            <Input id="job-number" value={editingJobOrder?.jobOrderNumber || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, jobOrderNumber: e.target.value}))} className="col-span-3" />
                        </div>
                         <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="customer" className="text-right">Customer</Label>
                            <Select value={editingJobOrder?.customerId || ''} onValueChange={(value) => setEditingJobOrder(prev => ({...prev, customerId: value}))}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Select a customer" />
                                </SelectTrigger>
                                <SelectContent>
                                    {customers.map(customer => (
                                        <SelectItem key={customer.id} value={customer.id}>{customer.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="date" className="text-right">Date</Label>
                            <Input id="date" type="date" value={format(new Date(editingJobOrder?.date || new Date()), 'yyyy-MM-dd')} onChange={(e) => setEditingJobOrder(prev => ({...prev, date: new Date(e.target.value).toISOString()}))} className="col-span-3" />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="status" className="text-right">Status</Label>
                            <Select value={editingJobOrder?.status || ''} onValueChange={(value) => setEditingJobOrder(prev => ({...prev, status: value as JobOrder['status']}))}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Select a status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Not Started">Not Started</SelectItem>
                                    <SelectItem value="In Progress">In Progress</SelectItem>
                                    <SelectItem value="Completed">Completed</SelectItem>
                                    <SelectItem value="Billed">Billed</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsJobOrderDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveJobOrder}>Save Job Order</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

             {/* New/Edit Job Item Dialog */}
             <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingItem && selectedJobOrder?.items.some(i => i.id === editingItem.id) ? "Edit Item" : "Add New Item"}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="item-sn">S/N</Label>
                            <Input id="item-sn" value={editingItem?.serialNumber || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, serialNumber: e.target.value} : null)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="item-desc">Equipment Description</Label>
                            <Textarea id="item-desc" value={editingItem?.description || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, description: e.target.value} : null)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="item-qty">Quantity</Label>
                            <Input id="item-qty" type="number" value={editingItem?.quantity || 1} onChange={(e) => setEditingItem(prev => prev ? {...prev, quantity: parseInt(e.target.value)} : null)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="item-status">Status</Label>
                            <Select value={editingItem?.status} onValueChange={(value) => setEditingItem(prev => prev ? {...prev, status: value as JobOrderItem['status']} : null)}>
                                <SelectTrigger><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Pending">Pending</SelectItem>
                                    <SelectItem value="In Progress">In Progress</SelectItem>
                                    <SelectItem value="Completed">Completed</SelectItem>
                                    <SelectItem value="On Hold">On Hold</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveItem}>Save Item</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Upload Document Dialog */}
            <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Upload Request Document</DialogTitle>
                        <DialogDescription>Select a file to associate with this job order.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <Label htmlFor="file-upload">File</Label>
                        <Input id="file-upload" type="file" onChange={(e) => setUploadFileObj(e.target.files?.[0] || null)} />
                        {isUploading && (
                            <div className="space-y-2">
                                <p className="text-sm text-muted-foreground">Uploading...</p>
                                <Progress value={uploadProgress} />
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleUploadFile} disabled={!uploadFileObj || isUploading}>
                            {isUploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Uploading...</>) : 'Upload'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
