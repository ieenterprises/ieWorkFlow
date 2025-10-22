
"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Edit } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function SuperAdminDashboardPage() {
    const { allBusinesses } = useSettings();

    const businesses = useMemo(() => {
        // You can add sorting or filtering here later
        return allBusinesses;
    }, [allBusinesses]);

    return (
        <div className="space-y-8">
            <PageHeader
                title="Super Admin Dashboard"
                description="Manage all businesses and their subscriptions on the platform."
            />

            <Card>
                <CardHeader>
                    <CardTitle>All Businesses</CardTitle>
                    <CardDescription>View and manage subscriptions for all registered businesses.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Business Name</TableHead>
                                <TableHead>Owner ID</TableHead>
                                <TableHead>Subscription Start Date</TableHead>
                                <TableHead>Subscription End Date</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {businesses.length > 0 ? (
                                businesses.map((business) => (
                                    <TableRow key={business.id}>
                                        <TableCell className="font-medium">{business.name}</TableCell>
                                        <TableCell className="font-mono text-xs">{business.owner_id}</TableCell>
                                        <TableCell>
                                            {format(new Date(business.created_at), "MMMM do, yyyy")}
                                        </TableCell>
                                        <TableCell>
                                            {business.subscriptionEndDate
                                                ? format(new Date(business.subscriptionEndDate), "MMMM do, yyyy")
                                                : "N/A"}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm">
                                                <Edit className="mr-2 h-4 w-4" />
                                                Manage
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        No businesses found.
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
