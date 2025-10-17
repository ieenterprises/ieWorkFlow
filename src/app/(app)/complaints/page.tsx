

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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Complaint } from "@/lib/types";
import { PlusCircle, Edit, Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, type ComplaintRow } from "./columns";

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
  const { complaints, addComplaint, updateComplaint, deleteComplaint, jobOrders, customers, loggedInUser } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingComplaint, setEditingComplaint] = useState<Partial<Complaint> | null>(null);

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
        date: editingComplaint.id ? editingComplaint.date : new Date().toISOString(),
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
        toast({ title: "Error saving complaint", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteComplaint = async (id: string) => {
    try {
        await deleteComplaint(id);
        toast({ title: "Complaint Deleted", variant: "destructive" });
    } catch (error: any) {
        toast({ title: "Error deleting complaint", description: error.message, variant: "destructive" });
    }
  };

  const handleJobOrderChange = (jobOrderId: string) => {
      const selectedJob = jobOrders.find(jo => jo.id === jobOrderId);
      if (selectedJob) {
          setEditingComplaint(prev => ({...prev, jobOrderId: jobOrderId, customerId: selectedJob.customerId, customerName: selectedJob.customerName}));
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
  
  const columns = useMemo(() => getColumns(handleOpenDialog, handleDeleteComplaint), [handleOpenDialog, handleDeleteComplaint]);

  return (
    <div className="space-y-8">
      <PageHeader title="Customer Complaints" description="Track and manage customer feedback and job issues." />
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar
          filterColumn="subject"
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
                <Select
                  required
                  value={editingComplaint.jobOrderId}
                  onValueChange={handleJobOrderChange}
                >
                  <SelectTrigger id="job-order"><SelectValue placeholder="Select a job order..."/></SelectTrigger>
                  <SelectContent>
                    {jobOrders.map(jo => (
                      <SelectItem key={jo.id} value={jo.id}>
                        #{jo.jobOrderNumber} - {jo.customerName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
