
"use client";

import { useState, useEffect } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Save, ExternalLink, Trash2, Edit, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { allFeatures } from "@/app/(app)/super-admin/page";
import { doc, setDoc, deleteDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings, type SubscriptionRequest } from "@/hooks/use-settings";

const initialFeaturePrices: Record<string, number> = {};
allFeatures.forEach(f => initialFeaturePrices[f.id] = 0.00);

export default function SubscriptionRequestsPage() {
    const { toast } = useToast();
    const { subscriptionRequests, platformSettings, setSubscriptionRequests } = useSettings();

    const [reviewRequest, setReviewRequest] = useState<SubscriptionRequest | null>(null);

    // State for platform settings
    const [bankName, setBankName] = useState("");
    const [accountName, setAccountName] = useState("");
    const [accountNumber, setAccountNumber] = useState("");
    const [trialPeriod, setTrialPeriod] = useState("0");
    const [prices, setPrices] = useState(initialFeaturePrices);

    useEffect(() => {
        if (platformSettings) {
            setBankName(platformSettings.bankName || '');
            setAccountName(platformSettings.accountName || '');
            setAccountNumber(platformSettings.accountNumber || '');
            setTrialPeriod(String(platformSettings.trialPeriod || '0'));
            setPrices(platformSettings.featurePrices || initialFeaturePrices);
        }
    }, [platformSettings]);

    const handlePriceChange = (feature: string, value: string) => {
        setPrices(prev => ({
            ...prev,
            [feature]: parseFloat(value) || 0,
        }));
    };
    
    const handleSaveSettings = async () => {
        try {
            const settingsRef = doc(db, 'global_settings', 'platform');
            await setDoc(settingsRef, {
                bankName,
                accountName,
                accountNumber,
                trialPeriod: Number(trialPeriod),
                featurePrices: prices,
            }, { merge: true });

            toast({
                title: "Settings Saved",
                description: "Platform settings have been updated successfully.",
            });
        } catch (error: any) {
            toast({
                title: "Error Saving Settings",
                description: error.message,
                variant: "destructive",
            });
        }
    }

    const handleDeleteRequest = async (requestId: string) => {
        try {
            await deleteDoc(doc(db, "subscription_requests", requestId));
            toast({ title: "Request Deleted", variant: "destructive" });
            // Optimistic update
            setSubscriptionRequests(prev => prev.filter(req => req.id !== requestId));
        } catch (error: any) {
            toast({ title: "Error", description: `Could not delete request: ${error.message}`, variant: "destructive" });
        }
    };
    
    const handleMarkAsTreated = async (requestId: string) => {
        try {
            await updateDoc(doc(db, "subscription_requests", requestId), { status: 'Treated' });
            toast({ title: "Request Marked as Treated" });
            setReviewRequest(null); // Close the dialog
        } catch (error: any) {
            toast({ title: "Error", description: `Could not update request: ${error.message}`, variant: "destructive" });
        }
    };

    return (
        <div className="space-y-8">
            <PageHeader
                title="Subscription Requests"
                description="Review and manage incoming subscription requests from businesses."
            />

            <Card>
                <CardHeader>
                    <CardTitle>Incoming Requests</CardTitle>
                    <CardDescription>
                        Review requests and then go to the Businesses page to update their subscription.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Business Name</TableHead>
                                <TableHead>Requested By</TableHead>
                                <TableHead>Duration</TableHead>
                                <TableHead>Total Cost</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {subscriptionRequests.length > 0 ? (
                                subscriptionRequests.map((req) => (
                                    <TableRow key={req.id}>
                                        <TableCell>{req.businessName}</TableCell>
                                        <TableCell>{req.requestedById}</TableCell>
                                        <TableCell>{req.duration} month(s)</TableCell>
                                        <TableCell>${req.totalCost.toFixed(2)}</TableCell>
                                        <TableCell>{req.status}</TableCell>
                                        <TableCell>{format(new Date(req.date), "PPP")}</TableCell>
                                        <TableCell className="text-right space-x-2">
                                            <Button variant="outline" size="sm" onClick={() => setReviewRequest(req)}>
                                                <Edit className="mr-2 h-4 w-4" /> Review
                                            </Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button variant="destructive" size="sm">
                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                          This will permanently delete the subscription request. This action cannot be undone.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleDeleteRequest(req.id)}>Confirm Delete</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
                                        No incoming requests.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Manage Platform Settings</CardTitle>
                    <CardDescription>
                        Set the monthly price for each feature and configure bank details for payments.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="bank-name">Bank Name</Label>
                            <Input id="bank-name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="account-name">Account Name</Label>
                            <Input id="account-name" value={accountName} onChange={(e) => setAccountName(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="account-number">Account Number</Label>
                            <Input id="account-number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-2 max-w-xs">
                        <Label htmlFor="trial-period">Default Trial Period (Days)</Label>
                        <Input id="trial-period" type="number" value={trialPeriod} onChange={(e) => setTrialPeriod(e.target.value)} />
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
                        {allFeatures.map((feature) => (
                            <div key={feature.id} className="space-y-2">
                                <Label htmlFor={`price-${feature.id}`}>{feature.label}</Label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">$</span>
                                    <Input
                                        id={`price-${feature.id}`}
                                        type="number"
                                        step="0.01"
                                        value={(prices[feature.id] || 0).toFixed(2)}
                                        onChange={(e) => handlePriceChange(feature.id, e.target.value)}
                                        className="pl-7"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
                <CardHeader>
                     <Button className="w-fit" onClick={handleSaveSettings}>
                        <Save className="mr-2 h-4 w-4" /> Save Settings
                    </Button>
                </CardHeader>
            </Card>

             {/* Review Request Dialog */}
            <Dialog open={!!reviewRequest} onOpenChange={(open) => !open && setReviewRequest(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Review Request from {reviewRequest?.businessName}</DialogTitle>
                        <DialogDescription>
                            Submitted by {reviewRequest?.requestedById} on {reviewRequest ? format(new Date(reviewRequest.date), "PPP") : ""}
                        </DialogDescription>
                    </DialogHeader>
                    {reviewRequest && (
                        <div className="space-y-4 py-4">
                            <div>
                                <h3 className="text-sm font-semibold mb-2">Subscription Details</h3>
                                <div className="p-4 border rounded-md space-y-2 bg-secondary/50">
                                    <div className="flex justify-between"><span>Duration:</span> <span>{reviewRequest.duration} month(s)</span></div>
                                    <div className="flex justify-between font-bold"><span>Total Cost:</span> <span>${reviewRequest.totalCost.toFixed(2)}</span></div>
                                </div>
                            </div>
                             <div>
                                <h3 className="text-sm font-semibold mb-2">Selected Features</h3>
                                <ul className="p-4 border rounded-md space-y-1 list-disc list-inside">
                                    {allFeatures
                                        .filter(f => reviewRequest.selectedFeatures[f.id])
                                        .map(f => <li key={f.id}>{f.label}</li>)
                                    }
                                </ul>
                            </div>
                             <div>
                                <h3 className="text-sm font-semibold mb-2">Proof of Payment</h3>
                                <Button variant="outline" asChild>
                                    <a href={reviewRequest.proofOfPaymentUrl} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink className="mr-2 h-4 w-4" /> View Proof
                                    </a>
                                </Button>
                            </div>
                        </div>
                    )}
                    <DialogFooter className="justify-between sm:justify-between">
                         <Button variant="outline" onClick={() => setReviewRequest(null)}>Close</Button>
                         <div className="flex gap-2">
                            <Button variant="outline" disabled>Activate Subscription</Button>
                            <Button className="bg-green-600 hover:bg-green-700" onClick={() => reviewRequest && handleMarkAsTreated(reviewRequest.id)}>
                                <Check className="mr-2 h-4 w-4" />
                                Mark as Treated
                            </Button>
                         </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
