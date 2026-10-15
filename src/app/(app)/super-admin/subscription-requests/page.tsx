
"use client";

import { useState, useEffect, useMemo } from "react";
import { format, addMonths, differenceInCalendarMonths } from "date-fns";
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
import { Save, ExternalLink, Trash2, Edit, Check, Calendar as CalendarIcon, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { allFeatures } from "@/lib/permissions";
import { doc, setDoc, deleteDoc, updateDoc, writeBatch, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings, type SubscriptionRequest, type Business, type FeatureSettings } from "@/hooks/use-settings";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";

const initialFeaturePrices: Record<string, number> = {};
allFeatures.forEach(f => initialFeaturePrices[f.id] = 0.00);

const currencySymbols: { [key: string]: string } = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AUD: 'A$',
  CAD: 'C$',
  CHF: 'Fr',
  CNY: '元',
  SEK: 'kr',
  NZD: 'NZ$',
  NGN: '₦',
};

export default function SubscriptionRequestsPage() {
    const { toast } = useToast();
    const { subscriptionRequests, platformSettings, setSubscriptionRequests, allBusinesses, setAllBusinesses } = useSettings();

    const [reviewRequest, setReviewRequest] = useState<SubscriptionRequest | null>(null);

    // State for platform settings
    const [bankName, setBankName] = useState("");
    const [accountName, setAccountName] = useState("");
    const [accountNumber, setAccountNumber] = useState("");
    const [trialPeriod, setTrialPeriod] = useState('0');
    const [prices, setPrices] = useState(initialFeaturePrices);
    
    // State for Manage Business Dialog
    const [isManageDialogOpen, setIsManageDialogOpen] = useState(false);
    const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
    const [subscriptionStartDate, setSubscriptionStartDate] = useState<Date | undefined>();
    const [subscriptionEndDate, setSubscriptionEndDate] = useState<Date | undefined>();
    const [subscriptionMonths, setSubscriptionMonths] = useState<number>(1);
    const [featureAccess, setFeatureAccess] = useState<FeatureSettings>({});
    const [isSaving, setIsSaving] = useState(false);

    // Currency conversion state
    const displayCurrency = useMemo(() => platformSettings?.superAdminCurrency || 'USD', [platformSettings]);
    const conversionRate = useMemo(() => platformSettings?.exchangeRates?.[displayCurrency] || 1, [platformSettings, displayCurrency]);
    
    const currencySymbol = useMemo(() => {
        return currencySymbols[displayCurrency] || '$';
    }, [displayCurrency]);


    useEffect(() => {
        if (platformSettings) {
            setBankName(platformSettings.bankName || '');
            setAccountName(platformSettings.accountName || '');
            setAccountNumber(platformSettings.accountNumber || '');
            setTrialPeriod(String(platformSettings.trialPeriod || '0'));
            setPrices(platformSettings.featurePrices || initialFeaturePrices);
        }
    }, [platformSettings]);
    
    useEffect(() => {
        if (selectedBusiness) {
          const startDate = new Date();
          const endDate = selectedBusiness.subscriptionEndDate ? new Date(selectedBusiness.subscriptionEndDate) : addMonths(new Date(), 1);
    
          setSubscriptionStartDate(startDate);
          setSubscriptionEndDate(endDate);
          
          const months = differenceInCalendarMonths(endDate, startDate) || 1;
          setSubscriptionMonths(months > 0 ? months : 1);
          
          const businessSettingsRef = doc(db, 'settings', selectedBusiness.id);
          getDoc(businessSettingsRef).then(docSnap => {
              if (docSnap.exists()) {
                  setFeatureAccess(docSnap.data().featureSettings || {});
              } else {
                  const defaultFeatures: FeatureSettings = {};
                  allFeatures.forEach(f => defaultFeatures[f.id] = true);
                  setFeatureAccess(defaultFeatures);
              }
          });
        }
    }, [selectedBusiness]);
      
    useEffect(() => {
        if (subscriptionStartDate && subscriptionMonths > 0) {
            setSubscriptionEndDate(addMonths(subscriptionStartDate, subscriptionMonths));
        }
    }, [subscriptionStartDate, subscriptionMonths]);


    const handlePriceChange = (feature: string, displayValue: string) => {
        const numericValue = parseFloat(displayValue) || 0;
        const baseValue = displayCurrency === 'USD' ? numericValue : numericValue / conversionRate;

        setPrices(prev => ({
            ...prev,
            [feature]: baseValue, // Always store the base value (USD)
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
              console.error("Application error:", error);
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
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: `Could not delete request: ${error.message}`, variant: "destructive" });
        }
    };
    
    const handleMarkAsTreated = async (requestId: string) => {
        try {
            await updateDoc(doc(db, "subscription_requests", requestId), { status: 'Treated' });
            toast({ title: "Request Marked as Treated" });
            setReviewRequest(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: `Could not update request: ${error.message}`, variant: "destructive" });
        }
    };
    
    const handleActivateSubscription = (request: SubscriptionRequest) => {
        const businessToManage = allBusinesses.find(b => b.id === request.businessId);
        if (!businessToManage) {
            toast({ title: "Error", description: "Could not find the associated business.", variant: "destructive" });
            return;
        }
        
        setSelectedBusiness(businessToManage);
        
        setSubscriptionStartDate(new Date());
        setSubscriptionMonths(request.duration);
        setSubscriptionEndDate(addMonths(new Date(), request.duration));
        setFeatureAccess(request.selectedFeatures);
        
        setReviewRequest(null);
        setIsManageDialogOpen(true);
    };
    
    const handleSaveChanges = async () => {
        if (!selectedBusiness || !subscriptionEndDate) return;
        setIsSaving(true);
        try {
            const businessDocRef = doc(db, 'businesses', selectedBusiness.id);
            const settingsDocRef = doc(db, 'settings', selectedBusiness.id);
            
            const batch = writeBatch(db);
            
            batch.update(businessDocRef, { subscriptionEndDate: subscriptionEndDate.toISOString() });
            batch.set(settingsDocRef, { featureSettings: featureAccess }, { merge: true });
            
            await batch.commit();

            setAllBusinesses(prev => 
                prev.map(b => b.id === selectedBusiness.id 
                    ? { ...b, subscriptionEndDate: subscriptionEndDate.toISOString() } 
                    : b
                )
            );

            toast({ title: "Success", description: "Business subscription updated successfully." });
            setIsManageDialogOpen(false);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: `Failed to update subscription: ${error.message}`, variant: 'destructive' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleFeatureToggle = (featureId: string) => {
        setFeatureAccess(prev => ({
            ...prev,
            [featureId]: !prev[featureId],
        }));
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
                        Set the monthly price for each feature and configure bank details for payments. Prices are stored in USD and will be converted for businesses.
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
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">{currencySymbol}</span>
                                    <Input
                                        id={`price-${feature.id}`}
                                        type="number"
                                        step="0.01"
                                        value={((prices[feature.id] || 0) * conversionRate).toFixed(2)}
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
                            <Button variant="default" onClick={() => reviewRequest && handleActivateSubscription(reviewRequest)}>Activate Subscription</Button>
                            <Button className="bg-green-600 hover:bg-green-700" onClick={() => reviewRequest && handleMarkAsTreated(reviewRequest.id)}>
                                <Check className="mr-2 h-4 w-4" />
                                Mark as Treated
                            </Button>
                         </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
             {/* Manage Business Dialog */}
            <Dialog open={isManageDialogOpen} onOpenChange={setIsManageDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Manage Business: {selectedBusiness?.name}</DialogTitle>
                    <DialogDescription>
                    Set subscription dates and manage feature access.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="start-date">Subscription Start Date</Label>
                        <Popover>
                        <PopoverTrigger asChild>
                            <Button
                            id="start-date"
                            variant={"outline"}
                            className={cn(
                                "w-full justify-start text-left font-normal",
                                !subscriptionStartDate && "text-muted-foreground"
                            )}
                            >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {subscriptionStartDate ? format(subscriptionStartDate, "PPP") : <span>Pick a date</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                            <Calendar
                            mode="single"
                            selected={subscriptionStartDate}
                            onSelect={setSubscriptionStartDate}
                            initialFocus
                            />
                        </PopoverContent>
                        </Popover>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="subscription-months">Subscription Months</Label>
                        <Input
                            id="subscription-months"
                            type="number"
                            value={subscriptionMonths}
                            onChange={(e) => setSubscriptionMonths(Number(e.target.value) || 1)}
                            min={1}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="end-date">Subscription End Date</Label>
                        <Popover>
                        <PopoverTrigger asChild>
                            <Button
                            id="end-date"
                            variant={"outline"}
                            className={cn(
                                "w-full justify-start text-left font-normal",
                                !subscriptionEndDate && "text-muted-foreground"
                            )}
                            >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {subscriptionEndDate ? format(subscriptionEndDate, "PPP") : <span>Pick a date</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                            <Calendar
                            mode="single"
                            selected={subscriptionEndDate}
                            onSelect={setSubscriptionEndDate}
                            initialFocus
                            />
                        </PopoverContent>
                        </Popover>
                    </div>
                    </div>
                    
                    <Separator />

                    <div>
                    <h3 className="text-base font-semibold mb-4">Feature Access</h3>
                    <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                        {allFeatures.map((feature) => (
                            <div key={feature.id} className="flex items-center justify-between">
                                <Label htmlFor={feature.id} className="font-normal">{feature.label}</Label>
                                <Switch
                                    id={feature.id}
                                    checked={featureAccess[feature.id] === true}
                                    onCheckedChange={() => handleFeatureToggle(feature.id)}
                                />
                            </div>
                        ))}
                    </div>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsManageDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Changes
                    </Button>
                </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
