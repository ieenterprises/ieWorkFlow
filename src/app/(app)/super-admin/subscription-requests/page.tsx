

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Save, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { allFeatures } from "@/app/(app)/super-admin/page";
import { doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings } from "@/hooks/use-settings";


const initialFeaturePrices: Record<string, number> = {};
allFeatures.forEach(f => initialFeaturePrices[f.id] = 0.00);

export default function SubscriptionRequestsPage() {
    const { toast } = useToast();
    const { subscriptionRequests, platformSettings } = useSettings();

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
                                        <TableCell>{req.duration} month(s)</TableCell>
                                        <TableCell>${req.totalCost.toFixed(2)}</TableCell>
                                        <TableCell>{req.status}</TableCell>
                                        <TableCell>{format(new Date(req.date), "PPP")}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm" asChild>
                                                <a href={req.proofOfPaymentUrl} target="_blank" rel="noopener noreferrer">
                                                    <ExternalLink className="mr-2 h-4 w-4" />
                                                    View Proof
                                                </a>
                                            </Button>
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
        </div>
    );
}
