"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { PlusCircle, UploadCloud, Paperclip } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns } from "./columns";
import { GeneralLedgerEntry, DocumentReference } from "@/lib/types";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { Separator } from "@/components/ui/separator";

const EMPTY_LEDGER_ENTRY: Partial<GeneralLedgerEntry> = {
  date: new Date().toISOString().split('T')[0],
  account: '',
  description: '',
  depreciation: 0,
  amount: 0,
  documents: [],
};

export default function GeneralLedgerPage() {
  const { currency, loggedInUser, generalLedgerEntries, addGeneralLedgerEntry, updateGeneralLedgerEntry, deleteGeneralLedgerEntry } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<GeneralLedgerEntry> | null>(null);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  
  const { toast } = useToast();

  const handleOpenDialog = (entry: Partial<GeneralLedgerEntry> | null) => {
    setEditingEntry(entry ? { ...entry } : { ...EMPTY_LEDGER_ENTRY });
    setIsDialogOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!editingEntry?.account || !editingEntry.description) {
        toast({ title: "Missing Information", description: "Please provide an account and description.", variant: "destructive" });
        return;
    }
    
    const entryData = {
        date: editingEntry.date!,
        account: editingEntry.account,
        description: editingEntry.description,
        depreciation: editingEntry.depreciation || 0,
        amount: editingEntry.amount!,
        documents: editingEntry.documents || [],
    };

    try {
        if (editingEntry.id) {
            await updateGeneralLedgerEntry(editingEntry.id, entryData);
            toast({ title: "Entry Updated" });
        } else {
            await addGeneralLedgerEntry(entryData);
            toast({ title: "Entry Added" });
        }
        setIsDialogOpen(false);
        setEditingEntry(null);
    } catch (error: any) {
        toast({ title: "Error Saving Entry", description: error.message, variant: "destructive"});
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await deleteGeneralLedgerEntry(id);
      toast({ title: "Entry Deleted", variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting entry", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDelete = async (selectedIds: string[]) => {
     try {
        await Promise.all(selectedIds.map(id => deleteGeneralLedgerEntry(id)));
        toast({
            title: `${selectedIds.length} entr(y/ies) deleted`,
            variant: "destructive",
        });
    } catch (error: any) {
        toast({
            title: "Error deleting entries",
            description: error.message,
            variant: "destructive",
        });
    }
  };

  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!editingEntry) return;
      setEditingEntry(prev => ({ ...prev, documents: [...(prev?.documents || []), ...uploadedPaths] }));
  };

  const columns = useMemo(() => getColumns(currency, handleOpenDialog, handleDeleteEntry), [currency, handleOpenDialog, handleDeleteEntry]);

  return (
    <div className="space-y-8">
      <PageHeader title="General Ledger" description="Record and manage your general ledger entries." />
      
      <DataTable columns={columns} data={generalLedgerEntries}>
        <DataTableToolbar 
          filterColumn="description"
          onDelete={loggedInUser?.permissions.includes('BULK_DELETE_RECORDS') ? handleBulkDelete : undefined}
        >
          <Button onClick={() => handleOpenDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Entry</Button>
        </DataTableToolbar>
      </DataTable>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEntry?.id ? "Edit Ledger Entry" : "Create New Ledger Entry"}</DialogTitle>
          </DialogHeader>
          {editingEntry && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="entry-date">Date</Label>
                <Input
                  id="entry-date"
                  type="date"
                  value={editingEntry.date}
                  onChange={(e) => setEditingEntry(prev => ({...prev!, date: e.target.value}))}
                />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-account">Account</Label>
                  <Input
                    id="entry-account"
                    placeholder="e.g., Owner's Drawings, Loan Payable"
                    value={editingEntry.account || ""}
                    onChange={(e) => setEditingEntry(prev => ({...prev!, account: e.target.value}))}
                  />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-description">Description</Label>
                  <Textarea
                    id="entry-description"
                    placeholder="Describe the transaction..."
                    value={editingEntry.description || ""}
                    onChange={(e) => setEditingEntry(prev => ({...prev!, description: e.target.value}))}
                    rows={3}
                  />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                      <Label htmlFor="entry-depreciation">Depreciation</Label>
                      <Input
                          id="entry-depreciation"
                          type="number"
                          step="0.01"
                          value={editingEntry.depreciation || ''}
                          onChange={(e) => setEditingEntry(prev => ({...prev!, depreciation: parseFloat(e.target.value) || 0 }))}
                      />
                </div>
                <div className="space-y-2">
                      <Label htmlFor="entry-amount">Amount</Label>
                      <Input
                          id="entry-amount"
                          type="number"
                          step="0.01"
                          value={editingEntry.amount || ''}
                          onChange={(e) => setEditingEntry(prev => ({...prev!, amount: parseFloat(e.target.value) || 0 }))}
                      />
                </div>
              </div>
              <Separator />
               <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <Label>Supporting Documents</Label>
                        <Button size="sm" variant="outline" type="button" onClick={() => setIsUploadDialogOpen(true)}>
                            <UploadCloud className="mr-2 h-4 w-4"/> Upload
                        </Button>
                    </div>
                    <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                            {(editingEntry.documents || []).length > 0 ? (
                                (editingEntry.documents || []).map(doc => (
                                    <div key={doc.path} className="flex items-center gap-2 text-sm p-1">
                                        <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                        <span className="truncate flex-1">{doc.path.split('/').pop()}</span>
                                    </div>
                                ))
                            ) : <p className="text-xs text-center text-muted-foreground p-2">No documents uploaded.</p>}
                    </div>
                </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveEntry}>Save Entry</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
       {editingEntry && (
            <DocumentUploadDialog
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                assetSale={{ assetId: editingEntry.id || `ledger_${Date.now()}`, buyerName: 'ledger_entry' }}
                subfolder="ledger_documents"
                onUploadComplete={handleUploadComplete}
            />
        )}
    </div>
  );
}
