
"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSettings } from "@/hooks/use-settings";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Calendar as CalendarIcon, Save } from "lucide-react";
import { format } from "date-fns";
import { doc, getDocs, collection, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import type { Business, User } from "@/lib/types";
import { cn } from "@/lib/utils";

type BusinessWithOwner = Business & { ownerEmail: string };

export default function SuperAdminPage() {
    const { loggedInUser, loadingUser } = useSettings();
    const router = useRouter();
    const [businesses, setBusinesses] = useState<BusinessWithOwner[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    useEffect(() => {
        if (!loadingUser && !loggedInUser?.isSuperAdmin) {
            router.push('/dashboard');
        }
    }, [loggedInUser, loadingUser, router]);

    useEffect(() => {
        const fetchBusinesses = async () => {
            if (loggedInUser?.isSuperAdmin) {
                try {
                    const businessesSnapshot = await getDocs(collection(db, "businesses"));
                    const usersSnapshot = await getDocs(collection(db, "users"));
                    const usersData = usersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as User[];

                    const businessesData: BusinessWithOwner[] = businessesSnapshot.docs.map(doc => {
                        const business = { id: doc.id, ...doc.data() } as Business;
                        const owner = usersData.find(u => u.id === business.owner_id);
                        return {
                            ...business,
                            ownerEmail: owner?.email || 'N/A',
                        };
                    });
                    setBusinesses(businessesData);
                } catch (error) {
                    console.error("Error fetching businesses:", error);
                    toast({ title: "Error", description: "Could not fetch business data.", variant: "destructive" });
                } finally {
                    setIsLoading(false);
                }
            }
        };

        fetchBusinesses();
    }, [loggedInUser?.isSuperAdmin, toast]);
    
    const handleDateChange = (businessId: string, date: Date | undefined) => {
        setBusinesses(prev => prev.map(b => b.id === businessId ? { ...b, subscriptionEndDate: date?.toISOString() || null } : b));
    };

    const handleSaveSubscription = async (businessId: string) => {
        const business = businesses.find(b => b.id === businessId);
        if (!business) return;

        try {
            const businessRef = doc(db, 'businesses', businessId);
            await updateDoc(businessRef, {
                subscriptionEndDate: business.subscriptionEndDate,
            });
            toast({ title: "Success", description: `Subscription for ${business.name} has been updated.` });
        } catch (error) {
            console.error("Error updating subscription:", error);
            toast({ title: "Error", description: "Could not update subscription.", variant: "destructive" });
        }
    };

    if (loadingUser || !loggedInUser?.isSuperAdmin) {
        return (
            <div className="flex h-screen w-full items-center justify-center">
                <p>Loading...</p>
            </div>
        );
    }
    
    return (
        <div className="p-4 sm:p-6 lg:p-8">
            <PageHeader title="Super Admin Dashboard" description="Manage all businesses on the platform." />
            
            <Card className="mt-8">
                <CardHeader>
                    <CardTitle>Business Subscriptions</CardTitle>
                    <CardDescription>View and manage the subscription status of all businesses.</CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Business Name</TableHead>
                                <TableHead>Owner Email</TableHead>
                                <TableHead>Subscription End Date</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={4} className="text-center h-24">Loading businesses...</TableCell></TableRow>
                            ) : businesses.length > 0 ? (
                                businesses.map(business => (
                                    <TableRow key={business.id}>
                                        <TableCell className="font-medium">{business.name}</TableCell>
                                        <TableCell>{business.ownerEmail}</TableCell>
                                        <TableCell>
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn(
                                                            "w-[240px] justify-start text-left font-normal",
                                                            !business.subscriptionEndDate && "text-muted-foreground"
                                                        )}
                                                    >
                                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                                        {business.subscriptionEndDate ? format(new Date(business.subscriptionEndDate), "PPP") : <span>Pick a date</span>}
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="start">
                                                    <Calendar
                                                        mode="single"
                                                        selected={business.subscriptionEndDate ? new Date(business.subscriptionEndDate) : undefined}
                                                        onSelect={(date) => handleDateChange(business.id, date)}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" onClick={() => handleSaveSubscription(business.id)}>
                                                <Save className="mr-2 h-4 w-4" /> Save
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow><TableCell colSpan={4} className="text-center h-24">No businesses found.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

    