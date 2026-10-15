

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
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Complaint } from "@/lib/types";
import { PlusCircle, Edit, Trash2, Check, ChevronsUpDown, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, type ComplaintRow } from "./columns";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { db } from "@/lib/firebase";
import { writeBatch, doc } from "firebase/firestore";


const EMPTY_COMPLAINT: Partial<Complaint> = {
  jobOrderId: "",
  customerId: "",
  customerName: "",
  subject: "",
  complaint: "",
  date: new Date().toISOString(),
  status: "Open",
};

export default function ComplaintsPage() {
  const { complaints, addComplaint, updateComplaint, deleteComplaint, jobOrders, customers, loggedInUser, complaintsNotificationCount } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingComplaint, setEditingComplaint] = useState<Partial<Complaint> | null>(null);
  const [jobOrderPopover, setJobOrderPopover] = useState(false);

  const { toast } = useToast();

  const handleOpenDialog = (complaint: Partial<Complaint> | null) => {
    setEditingComplaint(complaint ? { ...complaint } : { ...EMPTY_COMPLAINT });
    setIsDialogOpen(true);
  };
  
  const handleSaveComplaint = async () => {
    if (!editingComplaint || !loggedInUser?.businessId || !editingComplaint.jobOrderId || !editingComplaint.complaint || !editingComplaint.subject) {
        toast({ title: "Missing Information", description: "Please select a job order, enter a subject, and a complaint.", variant: "destructive" });
        return;
    }

    const selectedJob = jobOrders.find(jo => jo.id === editingComplaint.jobOrderId);

    const complaintData = {
        jobOrderId: editingComplaint.jobOrderId,
        customerId: selectedJob?.customerId || '',
        customerName: selectedJob?.customerName || '',
        subject: editingComplaint.subject,
        complaint: editingComplaint.complaint,
        date: (editingComplaint.id && editingComplaint.date) ? editingComplaint.date : new Date().toISOString(),
        status: editingComplaint.status || 'Open',
    };

    try {
        if (editingComplaint.id) {
            await updateComplaint(editingComplaint.id, complaintData);
            toast({ title: "Complaint Updated" });
        } else {
            await addComplaint(complaintData);
            toast({ title: "Complaint Logged" });
        }
        setIsDialogOpen(false);
        setEditingComplaint(null);
    } catch(error: any) {
          console.error("Application error:", error);
        toast({ title: "Error saving complaint", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteComplaint = async (id: string) => {
    try {
        await deleteComplaint(id);
        toast({ title: "Complaint Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error deleting complaint", description: error.message, variant: "destructive" });
    }
  };

   const handleBulkDelete = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "complaints", id));
    });

    try {
      await batch.commit();
      toast({
        title: `${selectedIds.length} complaint(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({
        title: "Error deleting complaints",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleJobOrderChange = (jobOrderId: string) => {
      const selectedJob = jobOrders.find(jo => jo.id === jobOrderId);
      if (selectedJob) {
          setEditingComplaint(prev => ({...prev, jobOrderId: jobOrderId, customerId: selectedJob.customerId, customerName: selectedJob.customerName}));
          setJobOrderPopover(false);
      }
  }

  const tableData = useMemo<ComplaintRow[]>(() => {
    return complaints.map(c => ({
        ...c,
        jobOrderNumber: jobOrders.find(jo => jo.id === c.jobOrderId)?.jobOrderNumber || 'N/A',
        // customerName is now directly on the complaint object, but we keep a fallback just in case
        customerName: c.customerName || customers.find(cust => cust.id === c.customerId)?.name || 'N/A',
    }));
  }, [complaints, jobOrders, customers]);
  
  const columns = useMemo(() => getColumns(handleOpenDialog, handleDeleteComplaint), []);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  return (
    <div className="space-y-8">
      <PageHeader title="Customer Complaints" description="Track and manage customer feedback and job issues.">
        {complaintsNotificationCount > 0 && (
          <Badge variant="outline" className="bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Open customer complaints awaiting resolution">
            <AlertCircle className="h-3.5 w-3.5 text-rose-600 animate-pulse" />
            <span>{complaintsNotificationCount} Open Complaints</span>
          </Badge>
        )}
      </PageHeader>
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar
          filterColumn="subject"
          onDelete={canBulkDelete ? handleBulkDelete : undefined}
          statuses={[
            { value: "Open", label: "Open" },
            { value: "Resolved", label: "Resolved" },
          ]}
        >
            <Button onClick={() => handleOpenDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Complaint</Button>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingComplaint?.id ? "Edit Complaint" : "Log New Complaint"}</DialogTitle>
          </DialogHeader>
          {editingComplaint && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="job-order">Job Order</Label>
                <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                    <PopoverTrigger asChild>
                        <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={jobOrderPopover}
                            className="w-full justify-between"
                        >
                            <span className="truncate">
                                {editingComplaint.jobOrderId
                                    ? `#${jobOrders.find(jo => jo.id === editingComplaint.jobOrderId)?.jobOrderNumber} - ${jobOrders.find(jo => jo.id === editingComplaint.jobOrderId)?.customerName}`
                                    : "Select a job order..."}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                            <CommandInput placeholder="Search job orders..." />
                            <CommandList>
                                <CommandEmpty>No job orders found.</CommandEmpty>
                                <CommandGroup>
                                    {jobOrders.map(jo => (
                                        <CommandItem
                                            key={jo.id}
                                            value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                            onSelect={() => handleJobOrderChange(jo.id)}
                                        >
                                            <Check
                                                className={cn(
                                                    "mr-2 h-4 w-4",
                                                    editingComplaint.jobOrderId === jo.id ? "opacity-100" : "opacity-0"
                                                )}
                                            />
                                            #{jo.jobOrderNumber} - {jo.customerName}
                                        </CommandItem>
                                    ))}
                                </CommandGroup>
                            </CommandList>
                        </Command>
                    </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    id="subject"
                    placeholder="e.g., 'Incorrect Threading'"
                    value={editingComplaint.subject || ""}
                    onChange={(e) => setEditingComplaint(prev => ({...prev, subject: e.target.value}))}
                  />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="complaint">Complaint Details</Label>
                  <Textarea
                    id="complaint"
                    placeholder="Describe the customer's issue..."
                    value={editingComplaint.complaint || ""}
                    onChange={(e) => setEditingComplaint(prev => ({...prev, complaint: e.target.value}))}
                    rows={4}
                  />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={editingComplaint.status}
                  onValueChange={(value) => setEditingComplaint(prev => ({...prev, status: value as 'Open' | 'Resolved'}))}
                >
                  <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Open">Open</SelectItem>
                    <SelectItem value="Resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveComplaint}>Save Complaint</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
