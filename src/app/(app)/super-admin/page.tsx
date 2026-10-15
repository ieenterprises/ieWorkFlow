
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
import { Edit, Calendar as CalendarIcon, Loader2, Trash2, Download } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { allFeatures } from "@/lib/permissions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { doc, getDoc, writeBatch, query, where, getDocs, collection, deleteDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { deleteBusinessUsers } from "../team/actions";
import { deleteFolderRecursive } from "@/lib/firebase-storage";
import Papa from "papaparse";

export default function SuperAdminDashboardPage() {
  const { allBusinesses, setAllBusinesses, users } = useSettings();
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
    return allBusinesses.map(business => {
      const owner = users.find(u => u.id === business.owner_id);
      return {
        ...business,
        ownerEmail: owner?.email || 'N/A',
      };
    });
  }, [allBusinesses, users]);
  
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

  const handleDeleteBusiness = async (business: Business) => {
    toast({ title: "Deletion Started", description: `Preparing to delete ${business.name}... This may take a moment.` });
    
    try {
        // Step 1: Get all user UIDs for the business
        const usersQuery = query(collection(db, 'users'), where('businessId', '==', business.id));
        const usersSnapshot = await getDocs(usersQuery);
        const userUids = usersSnapshot.docs.map(doc => doc.id);

        // Step 2: Delete all users from Firebase Auth
        if (userUids.length > 0) {
            const authDeleteResult = await deleteBusinessUsers(userUids);
            if (!authDeleteResult.success) {
                throw new Error(authDeleteResult.error || "Failed to delete users from authentication.");
            }
            toast({ title: "Authentication Cleared", description: `${userUids.length} user account(s) deleted.` });
        }

        // Step 3: Delete all Firestore documents associated with the business
        const collectionsToDelete = [
            'users', 'departments', 'job_orders', 'requests', 'inventory', 'inventory_categories', 
            'customers', 'suppliers', 'sales', 'open_tickets', 'taxes', 'payment_types', 
            'complaints', 'reminders', 'tasks', 'asset_reports', 'shifts', 'access_codes',
            'pos_devices', 'printers', 'workshop_stages', 'general_journal_ledger'
        ];
        
        const deletePromises = collectionsToDelete.map(async (coll) => {
            const q = query(collection(db, coll), where('businessId', '==', business.id));
            const snapshot = await getDocs(q);
            const batch = writeBatch(db);
            snapshot.docs.forEach(d => batch.delete(d.ref));
            await batch.commit();
        });
        
        await Promise.all(deletePromises);
        
        // Delete the main business and settings docs
        const finalBatch = writeBatch(db);
        finalBatch.delete(doc(db, 'businesses', business.id));
        finalBatch.delete(doc(db, 'settings', business.id));
        await finalBatch.commit();
        
        toast({ title: "Database Cleared", description: `All Firestore records for ${business.name} have been deleted.` });

        // Step 4: Delete all files from Firebase Storage (fire-and-forget for the UI)
        deleteFolderRecursive(business.id, '').then(() => {
            toast({ title: "Storage Cleared", description: `All files for ${business.name} have been deleted from storage.` });
        }).catch(storageError => {
            console.error("Storage deletion error:", storageError);
            toast({ title: "Storage Deletion Failed", description: "Could not automatically clear storage. Manual cleanup may be required.", variant: 'destructive' });
        });

        // Step 5: Update local state
        setAllBusinesses(prev => prev.filter(b => b.id !== business.id));
        
        toast({ title: "Business Deleted", description: `${business.name} has been completely removed.`, variant: "destructive" });

    } catch (error: any) {
        console.error("Full business deletion error:", error);
        toast({ title: "Deletion Failed", description: `An error occurred: ${error.message}. Some data may still exist.`, variant: "destructive" });
    }
  };

  const handleExport = () => {
    const dataToExport = businesses.map(business => ({
        'Business Name': business.name,
        'Owner ID': business.owner_id,
        'Owner Email': business.ownerEmail,
        'Subscription End Date': business.subscriptionEndDate
            ? format(new Date(business.subscriptionEndDate), "yyyy-MM-dd")
            : "N/A",
    }));

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "businesses_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  return (
    <div className="space-y-8">
      <PageHeader
        title="Super Admin Dashboard"
        description="Manage all businesses and their subscriptions on the platform."
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>All Businesses</CardTitle>
            <CardDescription>
              View and manage subscriptions for all registered businesses.
            </CardDescription>
          </div>
           <Button onClick={handleExport} variant="outline" size="sm">
              <Download className="mr-2 h-4 w-4" /> Export
           </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business Name</TableHead>
                <TableHead>Owner Email</TableHead>
                <TableHead>Subscription End Date</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {businesses.length > 0 ? (
                businesses.map((business) => (
                  <TableRow key={business.id}>
                    <TableCell className="font-medium">{business.name}</TableCell>
                    <TableCell>{business.ownerEmail}</TableCell>
                    <TableCell>
                      {business.subscriptionEndDate
                        ? format(new Date(business.subscriptionEndDate), "MMMM do, yyyy")
                        : "N/A"}
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="outline" size="sm" onClick={() => handleOpenManageDialog(business)}>
                        <Edit className="mr-2 h-4 w-4" />
                        Manage
                      </Button>
                      <AlertDialog>
                          <AlertDialogTrigger asChild>
                              <Button variant="destructive" size="sm">
                                  <Trash2 className="mr-2 h-4 w-4"/> Delete
                              </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                              <AlertDialogHeader>
                                  <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                      This will permanently delete the business <span className="font-bold">{business.name}</span> and all of its data, including users, files, and database records. This action cannot be undone.
                                  </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDeleteBusiness(business)} className="bg-destructive hover:bg-destructive/90">
                                      Confirm Deletion
                                  </AlertDialogAction>
                              </AlertDialogFooter>
                          </AlertDialogContent>
                      </AlertDialog>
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
