
"use client";

import { useMemo } from 'react';
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowRight, Check, X, CheckCircle } from 'lucide-react';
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
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Separator } from '@/components/ui/separator';

export default function DashboardPage() {
    const { loggedInUser, requests, jobOrders, currency, users } = useSettings();
    const { toast } = useToast();

    const assignedRequests = useMemo(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => req.assignedToId === loggedInUser.id && req.status === 'Pending')
            .map(req => ({
                ...req,
                jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                requester: users.find(u => u.id === req.requestedById),
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, requests, jobOrders, users]);

    const myMaterialRequests = useMemo(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => req.requestedById === loggedInUser.id && (req.status === 'Approved' || req.status === 'Completed'))
            .map(req => ({
                ...req,
                jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                assignee: users.find(u => u.id === req.assignedToId),
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, requests, jobOrders, users]);
    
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

    const handleMarkAsReceived = async (requestId: string) => {
        try {
            await updateDoc(doc(db, 'requests', requestId), { status: 'Completed' });
            toast({ title: 'Items Received', description: 'The request has been marked as completed.' });
        } catch (error: any) {
            toast({ title: 'Error updating status', description: error.message, variant: 'destructive' });
        }
    };

    if (!loggedInUser) {
        return <p>Loading user data...</p>;
    }

    return (
        <div className="space-y-8">
            <PageHeader 
                title={`Welcome back, ${loggedInUser.name}!`}
                description="Here's a quick overview of your assigned tasks and notifications."
            />

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <CardTitle>My Assigned Requests</CardTitle>
                    </div>
                    <CardDescription>
                        These are material and service requests assigned to you for approval or processing.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Accordion type="single" collapsible className="w-full">
                        {assignedRequests.length > 0 ? (
                            assignedRequests.map(req => (
                                <AccordionItem value={req.id} key={req.id}>
                                    <AccordionTrigger className="hover:no-underline">
                                        <div className="grid grid-cols-5 gap-4 text-sm text-left w-full pr-4">
                                            <div className="font-medium">{format(new Date(req.date), 'MMM d, yyyy')}</div>
                                            <div>{req.jobOrder ? `#${req.jobOrder.jobOrderNumber}` : 'N/A'}</div>
                                            <div>{req.requester?.name || 'N/A'}</div>
                                            <div>{currency}{req.totalCost.toFixed(2)}</div>
                                            <div>
                                                <Badge variant={req.status === 'Approved' ? 'default' : req.status === 'Rejected' ? 'destructive' : 'outline'}>
                                                    {req.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        <div className="p-4 bg-muted/50 rounded-md">
                                            <h4 className="font-semibold mb-2">Request Details</h4>
                                            <p className="text-sm text-muted-foreground mb-4">
                                                {req.description || 'No description provided.'}
                                            </p>
                                            <div className="flex justify-end gap-2">
                                                {req.status === 'Pending' && (
                                                    <>
                                                        <Button size="sm" variant="outline" onClick={() => handleApprove(req.id)}>
                                                            <Check className="mr-2 h-4 w-4" /> Approve
                                                        </Button>
                                                        <AlertDialog>
                                                            <AlertDialogTrigger asChild>
                                                                <Button size="sm" variant="destructive">
                                                                    <X className="mr-2 h-4 w-4" /> Reject
                                                                </Button>
                                                            </AlertDialogTrigger>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle>Are you sure you want to reject?</AlertDialogTitle>
                                                                    <AlertDialogDescription>This will permanently delete the request. This action cannot be undone.</AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => handleReject(req.id)} className="bg-destructive hover:bg-destructive/90">Confirm Reject</AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            ))
                        ) : (
                             <div className="h-24 text-center text-muted-foreground flex items-center justify-center">
                                You have no requests assigned to you.
                            </div>
                        )}
                    </Accordion>
                </CardContent>
            </Card>

            <Separator />

            <Card>
                 <CardHeader>
                    <CardTitle>My Material Requests</CardTitle>
                    <CardDescription>
                        Track the status of items you have requested.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Job Order</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Approved By</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {myMaterialRequests.length > 0 ? (
                                myMaterialRequests.map(req => (
                                    <TableRow key={req.id}>
                                        <TableCell>{format(new Date(req.date), 'MMM d, yyyy')}</TableCell>
                                        <TableCell>{req.jobOrder ? `#${req.jobOrder.jobOrderNumber}` : 'For Stock'}</TableCell>
                                        <TableCell>
                                            <Badge variant={req.status === 'Approved' ? 'default' : 'secondary'}>{req.status}</Badge>
                                        </TableCell>
                                        <TableCell>{req.assignee?.name || 'N/A'}</TableCell>
                                        <TableCell className="text-right">
                                            {req.status === 'Approved' && (
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button size="sm" variant="outline">
                                                            <CheckCircle className="mr-2 h-4 w-4" /> Mark as Received
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Confirm Receipt</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                Are you sure you have received all items for this request? This action will mark the request as completed.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleMarkAsReceived(req.id)}>Confirm</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">You have not made any requests yet.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
