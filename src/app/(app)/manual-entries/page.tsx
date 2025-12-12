
"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { ManualEntry } from "@/lib/types";
import { PlusCircle } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns } from "./columns";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { writeBatch, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const EMPTY_MANUAL_ENTRY: Partial<ManualEntry> = {
  description: "",
  amount: 0,
  date: new Date().toISOString().split('T')[0],
  category: 'other_operating_expense',
};

export default function ManualEntriesPage() {
  const { 
    manualEntries, 
    addManualEntry, 
    updateManualEntry, 
    deleteManualEntry, 
    loggedInUser 
  } = useSettings();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<ManualEntry> | null>(null);

  const { toast } = useToast();

  const handleOpenDialog = (entry: Partial<ManualEntry> | null) => {
    setEditingEntry(entry ? { ...entry } : { ...EMPTY_MANUAL_ENTRY });
    setIsDialogOpen(true);
  };
  
  const handleSaveEntry = async () => {
    if (!editingEntry || !loggedInUser?.businessId || !editingEntry.description) {
        toast({ title: "Description is required", variant: "destructive" });
        return;
    }

    const entryData = {
        description: editingEntry.description,
        amount: editingEntry.amount || 0,
        date: editingEntry.date || new Date().toISOString().split('T')[0],
        category: editingEntry.category || 'other_operating_expense',
    };

    try {
      if (editingEntry.id) {
        await updateManualEntry(editingEntry.id, entryData);
        toast({ title: "Entry Updated" });
      } else {
        await addManualEntry(entryData);
        toast({ title: "Entry Created" });
      }
      setIsDialogOpen(false);
      setEditingEntry(null);
    } catch(error: any) {
      toast({ title: "Error saving entry", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await deleteManualEntry(id);
      toast({ title: "Entry Deleted", variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting entry", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDelete = async (selectedIds: string[]) => {
    if (!loggedInUser?.businessId) return;
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "manual_entries", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} entr(y/ies) deleted`, variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting entries", description: error.message, variant: "destructive" });
    }
  };

  const { currency } = useSettings();
  const columns = useMemo(() => getColumns(handleOpenDialog, handleDeleteEntry, currency), [currency]);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  return (
    <div className="space-y-8">
      <PageHeader title="General Journal" description="Record transactions that are not part of daily operations." />
      
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>Journal</CardTitle>
              <CardDescription>A list of all manual financial entries.</CardDescription>
            </div>
            <Button onClick={() => handleOpenDialog(null)} size="sm"><PlusCircle className="mr-2 h-4 w-4" />Add Entry</Button>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={manualEntries}>
            <DataTableToolbar onDelete={canBulkDelete ? handleBulkDelete : undefined} filterColumn="description" />
          </DataTable>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingEntry?.id ? "Edit Entry" : "Add New Manual Entry"}</DialogTitle>
          </DialogHeader>
          {editingEntry && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                  <Label htmlFor="entry-date">Date</Label>
                  <Input id="entry-date" type="date" value={editingEntry.date || ''} onChange={(e) => setEditingEntry(p => ({...p!, date: e.target.value}))} required />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-description">Description</Label>
                  <Input id="entry-description" value={editingEntry.description || ""} onChange={(e) => setEditingEntry(p => ({...p!, description: e.target.value}))} required />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-amount">Amount</Label>
                  <Input id="entry-amount" type="number" step="0.01" value={editingEntry.amount || ""} onChange={(e) => setEditingEntry(p => ({...p!, amount: parseFloat(e.target.value) || 0}))} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveEntry}>Save Entry</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
