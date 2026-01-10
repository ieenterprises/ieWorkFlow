
"use client";

import { useState, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Trash2, Save } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { type Note, AssetReport, Request } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "./ui/card";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { ChevronsUpDown, Check, Send } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./ui/command";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { cn } from "@/lib/utils";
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
import { format } from "date-fns";

export function TodoSidebar({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { 
    notes,
    addNote,
    deleteNote,
    loggedInUser,
    assetReports,
    addAssetReport, 
    requests, 
    expenseCategories,
    users, 
    addReminder,
    deleteAssetReport,
  } = useSettings();
  
  const [newNoteContent, setNewNoteContent] = useState("");
  const { toast } = useToast();

  const [assetPopoverOpen, setAssetPopoverOpen] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [reportContent, setReportContent] = useState("");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);

  const assets = useMemo(() => {
    return requests
      .filter(req => {
        if (req.expenseCategoryId === 'MANUAL_ASSET') return true;
        const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
        return category?.type === 'Non-Current Asset (for Balance Sheet)';
      })
      .map(req => ({
        id: req.id,
        name: req.description || 'Unnamed Asset',
      }));
  }, [requests, expenseCategories]);

  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newNoteContent.trim() === "") return;
    try {
        await addNote({
            content: newNoteContent,
            updatedAt: new Date().toISOString()
        });
        setNewNoteContent("");
        toast({ title: "Note Added" });
    } catch(error) {
        toast({ title: "Error", description: "Could not add note.", variant: "destructive" });
    }
  };
  
  const handleSubmitReport = async () => {
    if (!selectedAssetId || !reportContent.trim() || !loggedInUser) {
        toast({ variant: 'destructive', title: 'Missing Information', description: 'Please select an asset and write a report.' });
        return;
    }
    if (!assigneeId) {
        toast({ variant: 'destructive', title: 'Assignee Required', description: 'Please assign the report to a user for review.' });
        return;
    }
    
    const asset = assets.find(a => a.id === selectedAssetId);
    if (!asset) return;

    const reportData: Omit<AssetReport, 'id'|'businessId'> = {
        assetIds: [selectedAssetId],
        assetNames: [asset.name],
        report: reportContent,
        reportedBy: loggedInUser.id,
        status: 'Submitted',
        requestDate: new Date().toISOString(),
        submissionDate: new Date().toISOString(),
        requestedBy: assigneeId,
    };
    
    const newReport = await addAssetReport(reportData);

    if (newReport) {
        await addReminder({
            assignedTo: assigneeId,
            message: `New report submitted by ${loggedInUser.name} for ${asset.name}.`,
            dueDate: new Date().toISOString(),
            status: 'Pending',
            createdBy: loggedInUser.id,
            relatedRequestId: newReport.id,
            createdAt: new Date().toISOString(),
        });
    }

    toast({ title: "Report Sent" });
    setReportContent("");
    setSelectedAssetId("");
    setAssigneeId(null);
  }

  const handleDeleteReport = async (reportId: string) => {
    try {
        await deleteAssetReport(reportId);
        toast({ title: 'Report Deleted', variant: 'destructive' });
    } catch (error: any) {
        toast({ title: 'Error Deleting Report', description: error.message, variant: 'destructive' });
    }
  };
  
  const recentReports = useMemo(() => {
    return assetReports
      .map(r => ({
          ...r,
          reportedByName: users.find(u => u.id === r.reportedBy)?.name || 'Unknown User'
      }))
      .sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime())
      .slice(0, 5);
  }, [assetReports, users]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Notes & Reports</SheetTitle>
          <SheetDescription>
            Jot down notes or create quick situation reports.
          </SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="notepad" className="flex-1 flex flex-col min-h-0">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="notepad">Notepad</TabsTrigger>
                <TabsTrigger value="report">Report</TabsTrigger>
            </TabsList>
            <TabsContent value="notepad" className="flex-1 flex flex-col min-h-0 pt-4">
                <ScrollArea className="flex-1 -mx-6 px-6">
                    <div className="space-y-3">
                        {notes.map(note => (
                            <Card key={note.id} className="relative group">
                                <CardContent className="p-4 whitespace-pre-wrap text-sm">
                                    {note.content}
                                </CardContent>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="absolute top-2 right-2 h-7 w-7 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Delete Note?</AlertDialogTitle>
                                            <AlertDialogDescription>This will permanently delete this note. This action cannot be undone.</AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction onClick={() => deleteNote(note.id)}>Delete</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </Card>
                        ))}
                         {notes.length === 0 && (
                            <div className="text-center text-muted-foreground py-10">
                                <p>No notes yet. Add one below!</p>
                            </div>
                        )}
                    </div>
                </ScrollArea>
                 <div className="mt-auto pt-4 border-t">
                    <form onSubmit={handleAddNoteSubmit} className="space-y-2">
                        <Label htmlFor="new-note">Add New Note</Label>
                        <Textarea
                            id="new-note"
                            placeholder="Start typing your note here..."
                            className="resize-none"
                            value={newNoteContent}
                            onChange={(e) => setNewNoteContent(e.target.value)}
                            required
                        />
                        <Button type="submit" className="w-full">
                            <Save className="mr-2 h-4 w-4" />
                            Save Note
                        </Button>
                    </form>
                </div>
            </TabsContent>
             <TabsContent value="report" className="flex-1 flex flex-col min-h-0">
                <ScrollArea className="flex-1 -mx-6 px-6">
                    <div className="space-y-4 py-4">
                        <div>
                            <Label htmlFor="asset-select">Asset</Label>
                            <Popover open={assetPopoverOpen} onOpenChange={setAssetPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={assetPopoverOpen}
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                            {selectedAssetId
                                                ? assets.find(a => a.id === selectedAssetId)?.name
                                                : "Select an asset..."}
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
                                                    <CommandItem
                                                        key={asset.id}
                                                        value={asset.name}
                                                        onSelect={() => {
                                                            setSelectedAssetId(asset.id)
                                                            setAssetPopoverOpen(false)
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                "mr-2 h-4 w-4",
                                                                selectedAssetId === asset.id ? "opacity-100" : "opacity-0"
                                                            )}
                                                        />
                                                        {asset.name}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div>
                            <Label htmlFor="assign-to-select">Submit Report To</Label>
                            <Select value={assigneeId || ''} onValueChange={setAssigneeId}>
                                <SelectTrigger id="assign-to-select">
                                    <SelectValue placeholder="Select who to notify..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {users.map(user => (
                                        <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <Label htmlFor="report-content">Situation Report</Label>
                            <Textarea
                                id="report-content"
                                value={reportContent}
                                onChange={e => setReportContent(e.target.value)}
                                placeholder="e.g., Generator diesel level at 25%."
                                rows={4}
                            />
                        </div>
                        <Button onClick={handleSubmitReport} className="w-full">
                            <Send className="mr-2 h-4 w-4" /> Send Report
                        </Button>
                    </div>
                    <div className="mt-4 pt-4 border-t">
                        <h4 className="font-medium mb-2">Recent Reports</h4>
                        <div className="space-y-2">
                            {recentReports.map(report => (
                                <div key={report.id} className="relative group p-2 border rounded-md text-sm">
                                    <p className="font-medium truncate">{report.assetNames.join(', ')}</p>
                                    <p className="text-xs text-muted-foreground pr-8">{report.report}</p>
                                    <p className="text-xs text-muted-foreground text-right mt-1">
                                        - {report.reportedByName}, {format(new Date(report.requestDate), 'MMM d, h:mm a')}
                                    </p>
                                    <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive/70 hover:text-destructive">
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>This will permanently delete this report. This action cannot be undone.</AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleDeleteReport(report.id)}>Delete</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                            ))}
                            {recentReports.length === 0 && (
                                <p className="text-xs text-muted-foreground text-center py-4">No recent reports.</p>
                            )}
                        </div>
                    </div>
                </ScrollArea>
             </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
