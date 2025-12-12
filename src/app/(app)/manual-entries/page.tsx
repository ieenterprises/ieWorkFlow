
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
import { PlusCircle, Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns } from "./columns";

// A simple, standalone type for our journal entries
export type GeneralJournalEntry = {
  id: string;
  date: string;
  account: string;
  description: string;
  debit?: number;
  credit?: number;
};

const uid = () => `entry_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_JOURNAL_ENTRY: Partial<GeneralJournalEntry> = {
  date: new Date().toISOString().split('T')[0],
  account: '',
  description: '',
  debit: 0,
  credit: 0,
};

export default function GeneralJournalPage() {
  const { currency } = useSettings();
  const [journalEntries, setJournalEntries] = useState<GeneralJournalEntry[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<GeneralJournalEntry> | null>(null);
  const { toast } = useToast();

  const handleOpenDialog = (entry: Partial<GeneralJournalEntry> | null) => {
    setEditingEntry(entry ? { ...entry } : { ...EMPTY_JOURNAL_ENTRY });
    setIsDialogOpen(true);
  };

  const handleSaveEntry = () => {
    if (!editingEntry?.account || !editingEntry.description) {
        toast({ title: "Missing Information", description: "Please provide an account and description.", variant: "destructive" });
        return;
    }

    if (editingEntry.id) {
        // Update existing entry
        setJournalEntries(prev => prev.map(e => e.id === editingEntry.id ? editingEntry as GeneralJournalEntry : e));
        toast({ title: "Entry Updated" });
    } else {
        // Add new entry
        setJournalEntries(prev => [...prev, { ...editingEntry, id: uid() } as GeneralJournalEntry]);
        toast({ title: "Entry Added" });
    }

    setIsDialogOpen(false);
    setEditingEntry(null);
  };

  const handleDeleteEntry = (id: string) => {
    setJournalEntries(prev => prev.filter(e => e.id !== id));
    toast({ title: "Entry Deleted", variant: "destructive" });
  };

  const handleBulkDelete = (selectedIds: string[]) => {
    setJournalEntries(prev => prev.filter(e => !selectedIds.includes(e.id)));
    toast({
      title: `${selectedIds.length} entr(y/ies) deleted`,
      variant: "destructive",
    });
  };

  const columns = useMemo(() => getColumns(currency, handleOpenDialog, handleDeleteEntry), [currency]);

  return (
    <div className="space-y-8">
      <PageHeader title="General Journal" description="Record miscellaneous financial transactions." />
      
      <DataTable columns={columns} data={journalEntries}>
        <DataTableToolbar 
          filterColumn="description"
          onDelete={handleBulkDelete}
        >
          <Button onClick={() => handleOpenDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Entry</Button>
        </DataTableToolbar>
      </DataTable>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEntry?.id ? "Edit Journal Entry" : "Create New Journal Entry"}</DialogTitle>
          </DialogHeader>
          {editingEntry && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="entry-date">Date</Label>
                <Input
                  id="entry-date"
                  type="date"
                  value={editingEntry.date}
                  onChange={(e) => setEditingEntry(prev => ({...prev, date: e.target.value}))}
                />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-account">Account</Label>
                  <Input
                    id="entry-account"
                    placeholder="e.g., Owner's Drawings, Loan Payable"
                    value={editingEntry.account || ""}
                    onChange={(e) => setEditingEntry(prev => ({...prev, account: e.target.value}))}
                  />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="entry-description">Description</Label>
                  <Textarea
                    id="entry-description"
                    placeholder="Describe the transaction..."
                    value={editingEntry.description || ""}
                    onChange={(e) => setEditingEntry(prev => ({...prev, description: e.target.value}))}
                    rows={3}
                  />
              </div>
               <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="entry-debit">Debit</Label>
                    <Input
                        id="entry-debit"
                        type="number"
                        step="0.01"
                        value={editingEntry.debit || ''}
                        onChange={(e) => setEditingEntry(prev => ({...prev, debit: parseFloat(e.target.value) || 0, credit: 0 }))}
                    />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="entry-credit">Credit</Label>
                    <Input
                        id="entry-credit"
                        type="number"
                        step="0.01"
                        value={editingEntry.credit || ''}
                        onChange={(e) => setEditingEntry(prev => ({...prev, credit: parseFloat(e.target.value) || 0, debit: 0 }))}
                    />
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
    </div>
  );
}
