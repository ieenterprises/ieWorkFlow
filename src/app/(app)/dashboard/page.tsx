
"use client";

import { useMemo, useState } from 'react';
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowRight, Check, X, CheckCircle, ArrowRightLeft } from 'lucide-react';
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
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getDashboardColumns, getAssignedRequestsColumns, type DashboardRequestRow } from "./columns";

export default function DashboardPage() {
    const { loggedInUser, requests, jobOrders, currency, users, logout } = useSettings();
    const { toast } = useToast();

    const assignedRequests = useMemo<DashboardRequestRow[]>(() => {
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

    const myMaterialRequests = useMemo<DashboardRequestRow[]>(() => {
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

    const assignedRequestsColumns = useMemo(() => getAssignedRequestsColumns(handleApprove, handleReject), []);
    const dashboardColumns = useMemo(() => getDashboardColumns(handleMarkAsReceived), []);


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

            <Card>
                <CardHeader>
                    <CardTitle>Assigned Requests</CardTitle>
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
        </div>
    );
}
