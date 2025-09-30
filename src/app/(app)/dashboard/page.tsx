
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
import { ArrowRight } from 'lucide-react';

export default function DashboardPage() {
    const { loggedInUser, requests, jobOrders, currency, users } = useSettings();

    const assignedRequests = useMemo(() => {
        if (!loggedInUser) return [];
        return requests
            .filter(req => req.assignedToId === loggedInUser.id)
            .map(req => ({
                ...req,
                jobOrder: jobOrders.find(jo => jo.id === req.jobOrderId),
                requester: users.find(u => u.id === req.requestedById),
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [loggedInUser, requests, jobOrders, users]);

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
                        <Button asChild variant="ghost">
                           <Link href="/requests">View All Requests <ArrowRight className="ml-2 h-4 w-4"/></Link>
                        </Button>
                    </div>
                    <CardDescription>
                        These are material and service requests assigned to you for approval or processing.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Job Order</TableHead>
                                <TableHead>Requested By</TableHead>
                                <TableHead>Total Cost</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {assignedRequests.length > 0 ? (
                                assignedRequests.map(req => (
                                    <TableRow key={req.id}>
                                        <TableCell>{format(new Date(req.date), 'MMM d, yyyy')}</TableCell>
                                        <TableCell>
                                            {req.jobOrder ? `#${req.jobOrder.jobOrderNumber}` : 'N/A'}
                                        </TableCell>
                                        <TableCell>{req.requester?.name || 'N/A'}</TableCell>
                                        <TableCell>{currency}{req.totalCost.toFixed(2)}</TableCell>
                                        <TableCell>
                                            <Badge variant={req.status === 'Approved' ? 'default' : 'outline'}>
                                                {req.status}
                                            </Badge>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                        You have no requests assigned to you.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
