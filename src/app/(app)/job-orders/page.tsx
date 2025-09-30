
"use client";

import { useState, useMemo, useCallback } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Printer, Eye, Truck, CheckCircle } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, Customer } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { collection, addDoc, updateDoc, deleteDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const EMPTY_JOB_ORDER: Partial<JobOrder> = {
    jobOrderNumber: '',
    customerId: '',
    customerName: '',
    date: new Date().toISOString(),
    status: 'Not Started',
    items: [],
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
    const { jobOrders, setJobOrders, customers, loggedInUser } = useSettings();
    const [selectedJobOrder, setSelectedJobOrder] = useState<JobOrder | null>(null);
    const [isNewJobOrderDialogOpen, setIsNewJobOrderDialogOpen] = useState(false);
    const [editingJobOrder, setEditingJobOrder] = useState<Partial<JobOrder> | null>(null);
    const { toast } = useToast();

    const sortedJobOrders = useMemo(() => {
        return [...jobOrders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [jobOrders]);

    const handleSelectJobOrder = (jobOrder: JobOrder) => {
        setSelectedJobOrder(jobOrder);
    };

    const handleAddNewJobOrder = () => {
        const nextJobOrderNumber = `2024-${(jobOrders.length + 1).toString().padStart(3, '0')}`;
        setEditingJobOrder({ ...EMPTY_JOB_ORDER, jobOrderNumber: nextJobOrderNumber });
        setIsNewJobOrderDialogOpen(true);
    };

    const handleSaveJobOrder = async () => {
        if (!editingJobOrder || !loggedInUser?.businessId) return;

        const jobOrderData: Omit<JobOrder, 'id'> = {
            jobOrderNumber: editingJobOrder.jobOrderNumber || '',
            customerId: editingJobOrder.customerId || '',
            customerName: customers.find(c => c.id === editingJobOrder.customerId)?.name || '',
            date: editingJobOrder.date || new Date().toISOString(),
            status: editingJobOrder.status || 'Not Started',
            items: editingJobOrder.items || [],
            businessId: loggedInUser.businessId,
        };

        try {
            if (editingJobOrder.id) {
                // Update existing
                await updateDoc(doc(db, 'job_orders', editingJobOrder.id), jobOrderData);
                toast({ title: "Job Order Updated" });
            } else {
                // Create new
                await addDoc(collection(db, 'job_orders'), jobOrderData);
                toast({ title: "Job Order Created" });
            }
            setIsNewJobOrderDialogOpen(false);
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

    return (
        <div className="flex h-full">
            {/* Master View */}
            <Card className="w-1/3 h-full flex flex-col">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>Job Orders</CardTitle>
                        <CardDescription>All jobs for your company.</CardDescription>
                    </div>
                    <Button size="sm" onClick={handleAddNewJobOrder}><PlusCircle className="mr-2" /> New Job</Button>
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
                                            <DropdownMenuItem onSelect={() => { setEditingJobOrder(selectedJobOrder); setIsNewJobOrderDialogOpen(true); }}>
                                                <Edit className="mr-2 h-4 w-4" /> Edit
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
                                    {selectedJobOrder.items.map(item => (
                                        <TableRow key={item.id}>
                                            <TableCell>{item.serialNumber}</TableCell>
                                            <TableCell className="font-medium">{item.description}</TableCell>
                                            <TableCell className="text-center">{item.quantity}</TableCell>
                                            <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                        <p>Select a job order to view its details.</p>
                    </div>
                )}
            </div>

            {/* New/Edit Job Order Dialog */}
            <Dialog open={isNewJobOrderDialogOpen} onOpenChange={setIsNewJobOrderDialogOpen}>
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
                        <Button variant="outline" onClick={() => setIsNewJobOrderDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveJobOrder}>Save Job Order</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
