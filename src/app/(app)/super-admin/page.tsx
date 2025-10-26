

"use client";

import { useMemo, useState, useEffect } from "react";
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
import { useSettings, type Business, type FeatureSettings } from "@/hooks/use-settings";
import { Edit, Calendar as CalendarIcon, Loader2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { allFeatures } from "@/lib/permissions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { doc, getDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";

export default function SuperAdminDashboardPage() {
  const { allBusinesses, setAllBusinesses } = useSettings();
  const router = useRouter();
  const { toast } = useToast();

  const [isManageDialogOpen, setIsManageDialogOpen] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [subscriptionStartDate, setSubscriptionStartDate] = useState<Date | undefined>();
  const [subscriptionEndDate, setSubscriptionEndDate] = useState<Date | undefined>();
  const [subscriptionMonths, setSubscriptionMonths] = useState<number>(1);
  const [featureAccess, setFeatureAccess] = useState<FeatureSettings>({});
  const [isSaving, setIsSaving] = useState(false);
  
  const businesses = useMemo(() => {
    return allBusinesses;
  }, [allBusinesses]);
  
  const handleOpenManageDialog = async (business: Business) => {
    setSelectedBusiness(business);
    
    const startDate = new Date();
    const endDate = business.subscriptionEndDate ? new Date(business.subscriptionEndDate) : addMonths(startDate, 1);
    
    setSubscriptionStartDate(startDate);
    setSubscriptionEndDate(endDate);
    
    const months = differenceInCalendarMonths(endDate, startDate) || 1;
    setSubscriptionMonths(months > 0 ? months : 1);
    
    // Fetch current feature settings for this business
    try {
        const settingsDocRef = doc(db, 'settings', business.id);
        const docSnap = await getDoc(settingsDocRef);
        if (docSnap.exists()) {
            setFeatureAccess(docSnap.data().featureSettings || {});
        } else {
             // If no settings doc, default all features to true
            const defaultFeatures: FeatureSettings = {};
            allFeatures.forEach(f => defaultFeatures[f.id] = true);
            setFeatureAccess(defaultFeatures);
        }
    } catch(e) {
        console.error("Failed to fetch feature settings:", e);
        const defaultFeatures: FeatureSettings = {};
        allFeatures.forEach(f => defaultFeatures[f.id] = true);
        setFeatureAccess(defaultFeatures);
    }
    
    setIsManageDialogOpen(true);
  };
  
  useEffect(() => {
    if (subscriptionStartDate && subscriptionMonths > 0) {
        setSubscriptionEndDate(addMonths(subscriptionStartDate, subscriptionMonths));
    }
  }, [subscriptionStartDate, subscriptionMonths]);
  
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
        title="Super Admin Dashboard"
        description="Manage all businesses and their subscriptions on the platform."
      />

      <Card>
        <CardHeader>
          <CardTitle>All Businesses</CardTitle>
          <CardDescription>
            View and manage subscriptions for all registered businesses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business Name</TableHead>
                <TableHead>Owner ID</TableHead>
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
                      {business.subscriptionEndDate
                        ? format(new Date(business.subscriptionEndDate), "MMMM do, yyyy")
                        : "N/A"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => handleOpenManageDialog(business)}>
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

