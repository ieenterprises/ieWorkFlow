
"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Request, AssetReport } from "@/lib/types";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getAssetColumns, getReportColumns, type AssetRow, type ReportRow } from "./columns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, ChevronsUpDown, Check } from "lucide-react";
import { collection, addDoc, doc, updateDoc, writeBatch, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";


const EMPTY_ASSET: Partial<Request> = {
    description: "",
    totalCost: 0,
    date: new Date().toISOString(),
    status: 'For Review', // Default to For Review
};

export default function AssetInspectionPage() {
  const { requests, expenseCategories, currency, loggedInUser, assetReports, addAssetReport, users, addExpenseCategory, deleteAssetReport, addReminder } = useSettings();
  const { toast } = useToast();

  const [isAssetDialogOpen, setIsAssetDialogOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Partial<Request> | null>(null);

  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);
  const [reportContent, setReportContent] = useState("");
  
  const [assetPopoverOpen, setAssetPopoverOpen] = useState(false);
  const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
  
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);

  const assets = useMemo<AssetRow[]>(() => {
    return requests
      .filter(req => {
        if (req.expenseCategoryId === 'MANUAL_ASSET') return true;
        const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
        return category?.type === 'Non-Current Asset (for Balance Sheet)';
      })
      .map(req => ({
        id: req.id,
        name: req.description || 'Unnamed Asset',
        purchaseDate: req.date,
        cost: req.totalCost,
        category: req.expenseCategoryName || 'N/A',
      }));
  }, [requests, expenseCategories]);
  
  const assetReportsForSelectedAsset = useMemo<ReportRow[]>(() => {
      if (!activeAssetId) return [];
      return assetReports
        .filter(r => r.assetIds.includes(activeAssetId))
        .map(r => ({
            ...r,
            reportedByName: users.find(u => u.id === r.reportedBy)?.name || 'N/A',
            requestedByName: users.find(u => u.id === r.requestedBy)?.name || 'N/A',
            assignedToNames: r.assignedToIds?.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ') || 'N/A'
        }))
        .sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
  }, [assetReports, activeAssetId, users]);


  const handleOpenAssetDialog = () => {
    setEditingAsset(EMPTY_ASSET);
    setIsAssetDialogOpen(true);
  };

  const handleSaveAsset = async () => {
    if (!editingAsset || !loggedInUser?.businessId || !editingAsset.description || editingAsset.totalCost <= 0) {
      toast({ title: "Missing Information", description: "Please provide a name and cost for the asset.", variant: "destructive" });
      return;
    }
    if (!editingAsset.assignedToIds || editingAsset.assignedToIds.length === 0) {
        toast({ title: "Assignee Required", description: "Please assign this asset to a user for review.", variant: "destructive"});
        return;
    }
    
    let assetCategory = expenseCategories.find(c => c.type === 'Non-Current Asset (for Balance Sheet)');
    
    if (!assetCategory) {
        const q = query(collection(db, 'expense_categories'), where('businessId', '==', loggedInUser.businessId), where('type', '==', 'Non-Current Asset (for Balance Sheet)'));
        const querySnapshot = await getDocs(q);
        if (querySnapshot.empty) {
            try {
                const newCatRef = await addExpenseCategory({ name: 'Non-Current Assets', type: 'Non-Current Asset (for Balance Sheet)' });
                assetCategory = { id: newCatRef.id, name: 'Non-Current Assets', type: 'Non-Current Asset (for Balance Sheet)', businessId: loggedInUser.businessId };
                toast({ title: "Configuration Updated", description: "A 'Non-Current Assets' category was automatically created for you."});
            } catch(e: any) {
                toast({ title: "Configuration Error", description: `Could not create required asset category: ${e.message}`, variant: "destructive"});
                return;
            }
        } else {
            assetCategory = { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as any;
        }
    }

    try {
      const assetData = {
        ...editingAsset,
        description: `Manually Added Asset: ${editingAsset.description}`,
        expenseCategoryId: assetCategory.id,
        expenseCategoryName: assetCategory.name,
        expenditureType: 'CAPEX',
        businessId: loggedInUser.businessId,
        requestedById: loggedInUser.id,
        status: 'For Review', // Set to for review
      };
      await addDoc(collection(db, 'requests'), assetData);
      toast({ title: "Asset Submitted for Review", description: "The new asset has been sent for approval." });
      setIsAssetDialogOpen(false);
    } catch (error: any) {
      toast({ title: "Error Saving Asset", description: error.message, variant: "destructive" });
    }
  };

  const handleOpenReportDialog = () => {
    if (!activeAssetId) return;
    setSelectedAssetIds([activeAssetId]); // Pre-select the active asset
    setAssignedToIds([]);
    setReportContent("");
    setIsReportDialogOpen(true);
  };
  
  const handleToggleAssetSelection = (assetId: string) => {
    setSelectedAssetIds(prev =>
      prev.includes(assetId)
        ? prev.filter(id => id !== assetId)
        : [...prev, assetId]
    );
  };

  const handleToggleAssigneeSelection = (userId: string) => {
    setAssignedToIds(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const handleReportAction = async (action: 'submit' | 'request') => {
    if (selectedAssetIds.length === 0 || !reportContent.trim() || !loggedInUser) {
        toast({ variant: "destructive", title: "Missing Information", description: "Please select an asset and provide report details." });
        return;
    }
    if (assignedToIds.length === 0) {
        toast({ variant: "destructive", title: "No Assignee", description: "Please select who to request a report from or submit the report to." });
        return;
    }

    const selectedAssets = assets.filter(a => selectedAssetIds.includes(a.id));

    const reportData: Omit<AssetReport, 'id' | 'businessId'> = {
        assetIds: selectedAssetIds,
        assetNames: selectedAssets.map(a => a.name),
        report: reportContent,
        requestDate: new Date().toISOString(),
        status: action === 'submit' ? 'Submitted' : 'Pending',
        ...(action === 'submit' && { 
            reportedBy: loggedInUser.id, 
            submissionDate: new Date().toISOString(),
            requestedBy: assignedToIds[0] // In direct submission, 'requestedBy' is the recipient.
        }),
        ...(action === 'request' && { 
            requestedBy: loggedInUser.id, 
            assignedToIds: assignedToIds 
        }),
    };

    try {
        const newReport = await addAssetReport(reportData);
        
        if (newReport) {
            const recipientIds = action === 'request' ? assignedToIds : [assignedToIds[0]];
            const messageAction = action === 'request' ? 'requested' : 'submitted';
            for (const assigneeId of recipientIds) {
                await addReminder({
                    assignedTo: assigneeId,
                    message: `Report ${messageAction} by ${loggedInUser.name} for: ${reportData.assetNames.join(', ')}.`,
                    dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours from now
                    status: 'Pending',
                    createdBy: loggedInUser.id,
                    relatedRequestId: newReport.id,
                    createdAt: new Date().toISOString(),
                });
            }
        }
        
        toast({ title: `Report ${action === 'submit' ? 'Submitted' : 'Requested'}` });
        setIsReportDialogOpen(false);
    } catch (error: any) {
        toast({ title: "Error", description: `Could not save report: ${error.message}`, variant: "destructive" });
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
        await deleteAssetReport(reportId);
        toast({ title: 'Report Deleted', variant: 'destructive' });
    } catch (error: any) {
        toast({ title: 'Error Deleting Report', description: error.message, variant: 'destructive' });
    }
  };

  const handleBulkDeleteReports = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "asset_reports", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} report(s) deleted`, variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting reports", description: error.message, variant: "destructive" });
    }
  };


  const assetColumns = useMemo(() => getAssetColumns(currency), [currency]);
  const reportColumns = useMemo(() => getReportColumns(handleDeleteReport), []);
  
  const handleRowClick = (row: any) => {
    setActiveAssetId(row.original.id);
  };
  
  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');


  return (
    <div className="space-y-8">
      <PageHeader title="Asset Inspection & Reporting" description="Manage and report on your company's non-current assets." />

      <div className="grid grid-cols-1 gap-8">
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
                <div>
                    <CardTitle>Asset Register</CardTitle>
                    <CardDescription>All non-current assets owned by the business.</CardDescription>
                </div>
                <Button onClick={handleOpenAssetDialog}><PlusCircle className="mr-2 h-4 w-4" /> Add Asset</Button>
            </div>
          </CardHeader>
          <CardContent>
            <DataTable columns={assetColumns} data={assets} onRowClick={handleRowClick}>
                <DataTableToolbar filterColumn="name" />
            </DataTable>
             <p className="text-xs text-muted-foreground mt-2">Click on a row to select an asset and view its reports.</p>
          </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle>Situation Reports</CardTitle>
                        <CardDescription>
                           {activeAssetId ? `Reports for ${assets.find(a=>a.id === activeAssetId)?.name}` : 'Select an asset to view its reports.'}
                        </CardDescription>
                    </div>
                     <Button onClick={handleOpenReportDialog} disabled={!activeAssetId}>
                        <PlusCircle className="mr-2 h-4 w-4" /> New Report
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                 <DataTable columns={reportColumns} data={assetReportsForSelectedAsset}>
                    <DataTableToolbar filterColumn="report" onDelete={canBulkDelete ? handleBulkDeleteReports : undefined} />
                </DataTable>
            </CardContent>
        </Card>
      </div>

      <Dialog open={isAssetDialogOpen} onOpenChange={setIsAssetDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add Manual Asset</DialogTitle>
                <DialogDescription>Add an asset that was not purchased through a requisition.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="asset-name">Asset Name</Label>
                    <Input id="asset-name" value={editingAsset?.description} onChange={(e) => setEditingAsset(p => ({...p!, description: e.target.value}))} />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="asset-cost">Original Cost</Label>
                    <Input id="asset-cost" type="number" value={editingAsset?.totalCost} onChange={(e) => setEditingAsset(p => ({...p!, totalCost: parseFloat(e.target.value) || 0}))} />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="asset-date">Purchase Date</Label>
                    <Input id="asset-date" type="date" value={editingAsset?.date ? editingAsset.date.split('T')[0] : ''} onChange={(e) => setEditingAsset(p => ({...p!, date: e.target.value}))} />
                </div>
                <div className="space-y-2">
                    <Label>Assign For Review</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                             <Button variant="outline" role="combobox" className="w-full justify-between">
                                <span className="truncate">
                                     {(editingAsset?.assignedToIds && editingAsset.assignedToIds.length > 0)
                                        ? `${editingAsset.assignedToIds.length} employee(s) selected`
                                        : "Select employee(s)..."}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                             <Command>
                                <CommandInput placeholder="Search employees..." />
                                <CommandList>
                                    <CommandEmpty>No users found.</CommandEmpty>
                                    <CommandGroup>
                                        {users.map(user => (
                                            <CommandItem key={user.id} onSelect={() => setEditingAsset(prev => {
                                                if (!prev) return null;
                                                const currentIds = prev.assignedToIds || [];
                                                const newIds = currentIds.includes(user.id)
                                                    ? currentIds.filter(id => id !== user.id)
                                                    : [...currentIds, user.id];
                                                return { ...prev, assignedToIds: newIds };
                                            })}>
                                                <Check className={cn("mr-2 h-4 w-4", editingAsset?.assignedToIds?.includes(user.id) ? "opacity-100" : "opacity-0")} />
                                                {user.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsAssetDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveAsset}>Save Asset</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>New Situation Report</DialogTitle>
                <DialogDescription>Submit a new report or request one from another employee.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
                <div className="space-y-2">
                    <Label>Asset(s)</Label>
                     <Popover open={assetPopoverOpen} onOpenChange={setAssetPopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full justify-between">
                                <span className="truncate">
                                    {selectedAssetIds.length > 0
                                        ? `${selectedAssetIds.length} asset(s) selected`
                                        : "Select asset(s)..."}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                                <CommandInput placeholder="Search assets..." />
                                <CommandList>
                                    <CommandEmpty>No assets found.</CommandEmpty>
                                    <CommandGroup>
                                        {assets.map(asset => (
                                            <CommandItem key={asset.id} onSelect={() => handleToggleAssetSelection(asset.id)}>
                                                <Check className={cn("mr-2 h-4 w-4", selectedAssetIds.includes(asset.id) ? "opacity-100" : "opacity-0")} />
                                                {asset.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                </div>
                 <div className="space-y-2">
                    <Label>Assign To / Submit To</Label>
                    <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full justify-between">
                                <span className="truncate">
                                     {assignedToIds.length > 0
                                        ? `${assignedToIds.length} employee(s) selected`
                                        : "Select employee(s)..."}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                             <Command>
                                <CommandInput placeholder="Search employees..." />
                                <CommandList>
                                    <CommandEmpty>No users found.</CommandEmpty>
                                    <CommandGroup>
                                        {users.map(user => (
                                            <CommandItem key={user.id} onSelect={() => handleToggleAssigneeSelection(user.id)}>
                                                <Check className={cn("mr-2 h-4 w-4", assignedToIds.includes(user.id) ? "opacity-100" : "opacity-0")} />
                                                {user.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                     <p className="text-xs text-muted-foreground">Select who to request a report from, or who to send a direct report to.</p>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="report-content">Report / Request Details</Label>
                    <Textarea 
                        id="report-content" 
                        value={reportContent} 
                        onChange={(e) => setReportContent(e.target.value)}
                        placeholder="e.g., Diesel is at 25%, needs topping up. OR Please provide an update on the generator status."
                        rows={5}
                    />
                </div>
            </div>
            <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between">
                <Button variant="secondary" onClick={() => handleReportAction('request')}>Request Report</Button>
                <div className="flex gap-2 self-end">
                    <Button variant="outline" onClick={() => setIsReportDialogOpen(false)}>Cancel</Button>
                    <Button onClick={() => handleReportAction('submit')}>Submit Report</Button>
                </div>
            </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
