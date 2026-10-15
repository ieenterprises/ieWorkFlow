
"use client";

import { useState, useMemo } from "react";
import { format } from "date-fns";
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
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Reminder, Request, User } from "@/lib/types";
import { PlusCircle, Bell, Check, Trash2, Edit, ChevronsUpDown, Eye } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const EMPTY_REMINDER: Partial<Reminder> = {
  assignedTo: "",
  message: "",
  dueDate: new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().split('T')[0],
  status: "Pending",
  relatedRequestId: "",
};

export default function RemindersPage() {
  const { reminders, addReminder, updateReminder, deleteReminder, users, requests, loggedInUser } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Partial<Reminder> | null>(null);
  const [relatedRequestPopover, setRelatedRequestPopover] = useState(false);
  const [isReminderPreview, setIsReminderPreview] = useState(false);

  const { toast } = useToast();

  const myReminders = useMemo(() => {
    if (!loggedInUser) return [];
    return reminders
      .filter(r => r.assignedTo === loggedInUser.id)
      .map(r => ({
        ...r,
        createdByInfo: users.find(u => u.id === r.createdBy),
        relatedRequestInfo: requests.find(req => req.id === r.relatedRequestId)
      }))
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [reminders, users, requests, loggedInUser]);

  const sentReminders = useMemo(() => {
    if (!loggedInUser) return [];
    return reminders
      .filter(r => r.createdBy === loggedInUser.id)
      .map(r => ({
        ...r,
        assignedToInfo: users.find(u => u.id === r.assignedTo),
        relatedRequestInfo: requests.find(req => req.id === r.relatedRequestId)
      }))
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [reminders, users, requests, loggedInUser]);

  const handleOpenDialog = (reminder: Partial<Reminder> | null, isPreview: boolean = false) => {
    setEditingReminder(reminder ? { ...reminder } : { ...EMPTY_REMINDER });
    setIsReminderPreview(isPreview);
    setIsDialogOpen(true);
  };
  
  const handleSaveReminder = async () => {
    if (!editingReminder || !loggedInUser || !editingReminder.assignedTo || !editingReminder.message || !editingReminder.dueDate) {
        toast({ title: "Missing Information", description: "Please fill out all required fields.", variant: "destructive" });
        return;
    }

    const reminderData = {
        createdBy: editingReminder.id ? editingReminder.createdBy : loggedInUser.id,
        assignedTo: editingReminder.assignedTo,
        message: editingReminder.message,
        dueDate: editingReminder.dueDate,
        status: editingReminder.status || 'Pending',
        relatedRequestId: editingReminder.relatedRequestId || '',
        createdAt: editingReminder.id ? editingReminder.createdAt : new Date().toISOString(),
    };

    try {
        if (editingReminder.id) {
            await updateReminder(editingReminder.id, reminderData);
            toast({ title: "Reminder Updated" });
        } else {
            await addReminder(reminderData as Omit<Reminder, 'id' | 'businessId'>);
            toast({ title: "Reminder Created" });
        }
        setIsDialogOpen(false);
        setEditingReminder(null);
    } catch(error: any) {
          console.error("Application error:", error);
        toast({ title: "Error saving reminder", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
        await deleteReminder(id);
        toast({ title: "Reminder Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error deleting reminder", description: error.message, variant: "destructive" });
    }
  };
  
  const ReminderCard = ({ reminder, isSent = false }: { reminder: any, isSent?: boolean }) => {
      const isOverdue = new Date(reminder.dueDate) < new Date() && reminder.status === 'Pending';
      return (
        <Card className={`relative ${reminder.status === 'Completed' ? 'bg-muted/50 text-muted-foreground' : ''}`}>
            <CardContent className="p-4 space-y-2">
                <div className="flex justify-between items-start">
                    <p className="font-semibold pr-4">{reminder.message}</p>
                    <div className="flex-shrink-0 flex items-center gap-2">
                        {isSent ? (
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenDialog(reminder, false)}>
                                <Edit className="h-4 w-4" />
                            </Button>
                        ) : (
                             <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenDialog(reminder, true)}>
                                <Eye className="h-4 w-4" />
                            </Button>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteReminder(reminder.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                        {!isSent && (
                            <Button size="sm" variant="outline" onClick={() => handleDeleteReminder(reminder.id)} title="Treated">
                                <Check className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Treated</span>
                            </Button>
                        )}
                    </div>
                </div>
                <Separator />
                <div className="text-xs text-muted-foreground space-y-1">
                    <div className="flex justify-between items-center">
                        <span>Due: <Badge variant={isOverdue ? "destructive" : "outline"}>{format(new Date(reminder.dueDate), "MMM dd, yyyy")}</Badge></span>
                        <span>{isSent ? `To: ${reminder.assignedToInfo?.name || 'N/A'}` : `From: ${reminder.createdByInfo?.name || 'N/A'}`}</span>
                    </div>
                    {reminder.relatedRequestInfo && (
                        <div>
                            <span>Related Request: <span className="font-medium">#{reminder.relatedRequestInfo.id.substring(0, 5)}...</span> ({reminder.relatedRequestInfo.description})</span>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
      );
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Reminders" description="Manage your tasks and reminders.">
        <Button onClick={() => handleOpenDialog(null)} title="New Reminder">
          <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">New Reminder</span>
        </Button>
      </PageHeader>
      
      <div className="grid md:grid-cols-2 gap-8">
        <Card>
            <CardHeader>
                <CardTitle>My Reminders</CardTitle>
                <CardDescription>Tasks and reminders assigned to you.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {myReminders.length > 0 ? myReminders.map(r => <ReminderCard key={r.id} reminder={r} />) : <p className="text-sm text-muted-foreground">You have no pending reminders.</p>}
            </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle>Sent Reminders</CardTitle>
                <CardDescription>Reminders you have sent to others.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {sentReminders.length > 0 ? sentReminders.map(r => <ReminderCard key={r.id} reminder={r} isSent />) : <p className="text-sm text-muted-foreground">You have not sent any reminders.</p>}
            </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isReminderPreview ? 'Reminder Details' : editingReminder?.id ? "Edit Reminder" : "Create New Reminder"}</DialogTitle>
          </DialogHeader>
          {editingReminder && (
            <div className="space-y-4 py-4">
              <fieldset disabled={isReminderPreview} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="assignTo">Assign To</Label>
                  <Select
                    required
                    value={editingReminder.assignedTo}
                    onValueChange={(value) => setEditingReminder(prev => ({...prev, assignedTo: value}))}
                  >
                    <SelectTrigger id="assignTo"><SelectValue placeholder="Select an employee..."/></SelectTrigger>
                    <SelectContent>
                      {users.map(user => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="message">Reminder Message</Label>
                    <Textarea
                      id="message"
                      placeholder="Describe the task or reminder..."
                      value={editingReminder.message || ""}
                      onChange={(e) => setEditingReminder(prev => ({...prev, message: e.target.value}))}
                      rows={3}
                    />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dueDate">Due Date</Label>
                  <Input
                      id="dueDate"
                      type="date"
                      value={editingReminder.dueDate ? format(new Date(editingReminder.dueDate), 'yyyy-MM-dd') : ''}
                      onChange={(e) => setEditingReminder(prev => ({...prev, dueDate: e.target.value}))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="relatedRequest">Related Request (Optional)</Label>
                  <Popover open={relatedRequestPopover} onOpenChange={setRelatedRequestPopover}>
                      <PopoverTrigger asChild>
                          <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={relatedRequestPopover}
                              className="w-full justify-between"
                          >
                              <span className="truncate">
                                  {editingReminder.relatedRequestId
                                      ? `#${requests.find(r => r.id === editingReminder.relatedRequestId)?.id.substring(0,5)}...`
                                      : "Link to a request..."}
                              </span>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command>
                              <CommandInput placeholder="Search requests..." />
                              <CommandList>
                                  <CommandEmpty>No requests found.</CommandEmpty>
                                  <CommandGroup>
                                      <CommandItem
                                          value="none"
                                          onSelect={() => {
                                              setEditingReminder(prev => ({...prev, relatedRequestId: ''}));
                                              setRelatedRequestPopover(false);
                                          }}
                                      >
                                          <Check
                                              className={cn(
                                                  "mr-2 h-4 w-4",
                                                  !editingReminder.relatedRequestId ? "opacity-100" : "opacity-0"
                                              )}
                                          />
                                          None
                                      </CommandItem>
                                      {requests.map(req => (
                                          <CommandItem
                                              key={req.id}
                                              value={`${req.id} ${req.description}`}
                                              onSelect={() => {
                                                  setEditingReminder(prev => ({...prev, relatedRequestId: req.id}));
                                                  setRelatedRequestPopover(false);
                                              }}
                                          >
                                              <Check
                                                  className={cn(
                                                      "mr-2 h-4 w-4",
                                                      editingReminder.relatedRequestId === req.id ? "opacity-100" : "opacity-0"
                                                  )}
                                              />
                                              #{req.id.substring(0, 5)}... ({req.description || 'No description'})
                                          </CommandItem>
                                      ))}
                                  </CommandGroup>
                              </CommandList>
                          </Command>
                      </PopoverContent>
                  </Popover>
                </div>
              </fieldset>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>{isReminderPreview ? 'Close' : 'Cancel'}</Button>
            {!isReminderPreview && <Button onClick={handleSaveReminder}>Save Reminder</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
