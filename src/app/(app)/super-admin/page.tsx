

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
import { Edit, Calendar as CalendarIcon, Check, Loader2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { updateDoc, doc, writeBatch, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { Separator } from "@/components/ui/separator";

export const allFeatures = [
    { id: 'job-orders', label: 'Job Orders', description: 'Manage and track customer job orders and quotes.' },
    { id: 'workshop', label: 'WorkFlow', description: 'Visualize and manage the production process with custom stages.' },
    { id: 'complaints', label: 'Complaints', description: 'Log and resolve customer complaints and job callbacks.' },
    { id: 'requests', label: 'Requests', description: 'Create and track internal requests for materials from existing stock.' },
    { id: 'requisitions', label: 'Requisitions', description: 'Manage purchase requisitions for new inventory items.' },
    { id: 'financials', label: 'Financials', description: 'View comprehensive financial reports, including income and expenditures.' },
    { id: 'operations-tracker', label: 'Operations Tracker', description: 'Monitor paid/unpaid jobs and expenses, and track inventory usage.' },
    { id: 'inventory', label: 'Inventory', description: 'A complete system for managing inventory items, categories, and stock levels.' },
    { id: 'quick-inventory', label: 'Quick Add Inventory', description: 'Quickly add items to inventory using a camera for item and invoice capture.' },
    { id: 'file-manager', label: 'File Manager', description: 'A secure, cloud-based file management system for your organization.' },
    { id: 'client-base', label: 'Client Base', description: 'Manage all your customers and suppliers in one place.' },
    { id: 'team', label: 'User Management', description: 'Manage team members, roles, and permissions.' },
];

export default function SuperAdminDashboardPage() {
  const { allBusinesses, setAllBusinesses } = useSettings();
  const [isManageDialogOpen, setIsManageDialogOpen] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [subscriptionStartDate, setSubscriptionStartDate] = useState<Date | undefined>();
  const [subscriptionEndDate, setSubscriptionEndDate] = useState<Date | undefined>();
  const [subscriptionMonths, setSubscriptionMonths] = useState<number>(1);
  const [featureAccess, setFeatureAccess] = useState<FeatureSettings>({});
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  const businesses = useMemo(() => {
    return allBusinesses;
  }, [allBusinesses]);


  useEffect(() => {
    if (selectedBusiness) {
      const startDate = selectedBusiness.subscriptionEndDate
        ? new Date(selectedBusiness.created_at) // Assuming created_at is start date
        : new Date();
      const endDate = selectedBusiness.subscriptionEndDate
        ? new Date(selectedBusiness.subscriptionEndDate)
        : addMonths(new Date(), 1);

      setSubscriptionStartDate(startDate);
      setSubscriptionEndDate(endDate);
      
      const months = differenceInCalendarMonths(endDate, startDate) || 1;
      setSubscriptionMonths(months);
      
      const businessSettingsRef = doc(db, 'settings', selectedBusiness.id);
      getDoc(businessSettingsRef).then(docSnap => {
          if (docSnap.exists()) {
              setFeatureAccess(docSnap.data().featureSettings || {});
          } else {
              // Set all features to true by default if no settings exist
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


  const handleManageClick = (business: Business) => {
    setSelectedBusiness(business);
    setIsManageDialogOpen(true);
  };
  
  const handleFeatureToggle = (featureId: string) => {
    setFeatureAccess(prev => ({
      ...prev,
      [featureId]: !prev[featureId],
    }));
  };
  
  const handleSaveChanges = async () => {
    if (!selectedBusiness || !subscriptionEndDate) return;
    setIsSaving(true);
    try {
        const businessDocRef = doc(db, 'businesses', selectedBusiness.id);
        const settingsDocRef = doc(db, 'settings', selectedBusiness.id);
        
        // Batch write to update both documents
        const batch = writeBatch(db);
        
        batch.update(businessDocRef, { subscriptionEndDate: subscriptionEndDate.toISOString() });
        batch.set(settingsDocRef, { featureSettings: featureAccess }, { merge: true });
        
        await batch.commit();

        // Optimistically update local state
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
                      <Button variant="outline" size="sm" onClick={() => handleManageClick(business)}>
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
