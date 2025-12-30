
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
import { PlusCircle } from "lucide-react";
import { collection, addDoc, doc, updateDoc, writeBatch, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

const EMPTY_ASSET: Partial<Request> = {
    description: "",
    totalCost: 0,
    date: new Date().toISOString(),
    status: 'Completed', // Mark as completed since it's a direct entry
};

const EMPTY_REPORT: Partial<AssetReport> = {
    report: "",
    date: new Date().toISOString(),
};

export default function AssetInspectionPage() {
  const { requests, expenseCategories, currency, loggedInUser, assetReports, addAssetReport, users, addExpenseCategory } = useSettings();
  const { toast } = useToast();

  const [isAssetDialogOpen, setIsAssetDialogOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Partial<Request> | null>(null);

  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<Partial<AssetReport> | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<AssetRow | null>(null);
  
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);

  const assets = useMemo<AssetRow[]>(() => {
    return requests
      .filter(req => {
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
        .filter(r => r.assetId === activeAssetId)
        .map(r => ({
            ...r,
            reportedByName: users.find(u => u.id === r.reportedBy)?.name || 'Unknown User'
        }))
        .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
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
    
    let assetCategory = expenseCategories.find(c => c.type === 'Non-Current Asset (for Balance Sheet)');
    
    if (!assetCategory) {
        try {
            await addExpenseCategory({ name: 'Non-Current Assets', type: 'Non-Current Asset (for Balance Sheet)' });
            // Re-fetch or find the newly created category. For now, we'll construct it.
            // This is a simplification. A more robust solution might refetch categories.
            const newCategories = await getDocs(query(collection(db, 'expense_categories'), where('businessId', '==', loggedInUser.businessId), where('type', '==', 'Non-Current Asset (for Balance Sheet)')));
            if (!newCategories.empty) {
                const newCatDoc = newCategories.docs[0];
                assetCategory = { id: newCatDoc.id, ...newCatDoc.data() } as any;
            } else {
                 throw new Error("Failed to create and retrieve the asset category.");
            }
            toast({ title: "Configuration Updated", description: "A 'Non-Current Assets' category was automatically created for you in Financials settings."});
        } catch(e: any) {
            toast({ title: "Configuration Error", description: `Could not create required asset category: ${e.message}`, variant: "destructive"});
            return;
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
        requestedById: loggedInUser.id, // Attribute manual entry to current user
      };
      await addDoc(collection(db, 'requests'), assetData);
      toast({ title: "Asset Added", description: "The new asset has been added and will reflect in your financials." });
      setIsAssetDialogOpen(false);
    } catch (error: any) {
      toast({ title: "Error Saving Asset", description: error.message, variant: "destructive" });
    }
  };

  const handleOpenReportDialog = () => {
    if (!activeAssetId) return;
    const asset = assets.find(a => a.id === activeAssetId);
    if (!asset) return;

    setSelectedAsset(asset);
    setEditingReport({ ...EMPTY_REPORT, assetId: asset.id, assetName: asset.name });
    setIsReportDialogOpen(true);
  };

  const handleSaveReport = async () => {
    if (!editingReport || !loggedInUser?.businessId || !editingReport.report || !editingReport.assetId) {
      toast({ title: "Report is empty", variant: "destructive" });
      return;
    }
    
    try {
        const reportData = {
            ...editingReport,
            reportedBy: loggedInUser.id,
            date: new Date().toISOString(),
        };
        await addAssetReport(reportData as Omit<AssetReport, 'id' | 'businessId'>);
        toast({ title: "Report Submitted", description: "Your situation report has been saved." });
        setIsReportDialogOpen(false);
    } catch (error: any) {
         toast({ title: "Error Saving Report", description: error.message, variant: "destructive" });
    }
  };

  const assetColumns = useMemo(() => getAssetColumns(currency), [currency]);
  const reportColumns = useMemo(() => getReportColumns(), []);
  
  const handleRowClick = (row: any) => {
    setActiveAssetId(row.original.id);
  };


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
                    <DataTableToolbar />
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
                <DialogDescription>
                    For asset: <span className="font-semibold">{selectedAsset?.name}</span>
                </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
                 <div className="space-y-2">
                    <Label htmlFor="report-content">Report Details</Label>
                    <Textarea 
                        id="report-content" 
                        value={editingReport?.report || ""} 
                        onChange={(e) => setEditingReport(p => ({...p!, report: e.target.value}))}
                        placeholder="e.g., Diesel is at 25%, needs topping up."
                        rows={5}
                    />
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsReportDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveReport}>Submit Report</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
