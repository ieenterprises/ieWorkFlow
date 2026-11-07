

"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
} from "@/components/ui/alert-dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Task, User } from "@/lib/types";
import { PlusCircle, Check, ChevronsUpDown, ClipboardList, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, type TaskRow } from "./columns";
import { cn } from "@/lib/utils";
import { db } from "@/lib/firebase";
import { writeBatch, doc, deleteDoc } from "firebase/firestore";
import { format } from "date-fns";
import { hasActionPermission } from "@/lib/permissions";


const EMPTY_TASK: Partial<Task> = {
  jobOrderId: "",
  description: "",
  assignedToIds: [],
  dueDate: new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().split('T')[0],
  status: "Pending",
};

export default function TasksPage() {
  const { tasks, addTask, updateTask, jobOrders, users, loggedInUser, departments, tasksNotificationCount } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Partial<Task> | null>(null);
  const [jobOrderPopoverOpen, setJobOrderPopoverOpen] = useState(false);
  const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
  const [dueTime, setDueTime] = useState("17:00");

  const { toast } = useToast();

  const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
  const canManageTasks = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_TASKS', userRole), [loggedInUser, userRole]);

  const handleOpenDialog = (task: Partial<Task> | null) => {
    if (!canManageTasks) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to create or edit tasks.",
        variant: "destructive",
      });
      return;
    }
    const taskToEdit = task ? { ...task } : { ...EMPTY_TASK };
    setEditingTask(taskToEdit);
    setDueTime(taskToEdit.dueDate ? format(new Date(taskToEdit.dueDate), 'HH:mm') : "17:00");
    setIsDialogOpen(true);
  };
  
  const handleSaveTask = async () => {
    if (!canManageTasks) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to create or edit tasks.",
        variant: "destructive",
      });
      return;
    }
    if (!editingTask || !loggedInUser?.businessId || !editingTask.jobOrderId || !editingTask.description || !editingTask.assignedToIds || editingTask.assignedToIds.length === 0 || !editingTask.dueDate) {
        toast({ title: "Missing Information", description: "Please select a job, enter a description, and assign to at least one user.", variant: "destructive" });
        return;
    }

    const [hours, minutes] = dueTime.split(':').map(Number);
    const datePart = new Date(editingTask.dueDate);
    const finalDueDate = new Date(datePart.getFullYear(), datePart.getMonth(), datePart.getDate(), hours, minutes);

    const taskData: Omit<Task, 'id' | 'businessId'> = {
        jobOrderId: editingTask.jobOrderId,
        description: editingTask.description,
        assignedToIds: editingTask.assignedToIds,
        createdBy: (editingTask.id ? editingTask.createdBy : loggedInUser.id) || loggedInUser.id,
        dueDate: finalDueDate.toISOString(),
        status: editingTask.status || 'Pending',
        createdAt: editingTask.createdAt || new Date().toISOString(),
    };

    try {
        if (editingTask.id) {
            await updateTask(editingTask.id, taskData);
            toast({ title: "Task Updated" });
        } else {
            await addTask(taskData);
            toast({ title: "Task Created" });
        }
        setIsDialogOpen(false);
        setEditingTask(null);
    } catch(error: any) {
          console.error("Application error:", error);
        toast({ title: "Error saving task", description: error.message, variant: "destructive" });
    }
  };

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [bulkTasksToDelete, setBulkTasksToDelete] = useState<string[] | null>(null);

  const promptDeleteTask = (id: string) => {
    const target = tasks.find(t => t.id === id);
    if (target) {
      setTaskToDelete(target);
    } else {
      handleDeleteTask(id);
    }
  };

  const promptBulkDelete = (ids: string[]) => {
    setBulkTasksToDelete(ids);
  };

  const handleDeleteTask = async (id: string) => {
    try {
        const targetTask = tasks.find(t => t.id === id);
        await archiveAndSoftDelete({
          collectionName: "tasks",
          id,
          docData: targetTask,
          user: loggedInUser,
          businessId: loggedInUser?.businessId,
        });
        toast({ title: "Task Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error deleting task", description: error.message, variant: "destructive" });
    }
  };

   const handleBulkDelete = async (selectedIds: string[]) => {
    try {
      for (const id of selectedIds) {
        const targetTask = tasks.find(t => t.id === id);
        await archiveAndSoftDelete({
          collectionName: "tasks",
          id,
          docData: targetTask,
          user: loggedInUser,
          businessId: loggedInUser?.businessId,
        });
      }
      toast({
        title: `${selectedIds.length} task(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({
        title: "Error deleting tasks",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleJobOrderChange = (jobOrderId: string) => {
    setEditingTask(prev => ({...prev, jobOrderId: jobOrderId}));
    setJobOrderPopoverOpen(false);
  }

  const tableData = useMemo<TaskRow[]>(() => {
    return tasks.map(t => ({
        ...t,
        jobOrderNumber: jobOrders.find(jo => jo.id === t.jobOrderId)?.jobOrderNumber || 'N/A',
        assigneesInfo: t.assignedToIds.map(id => users.find(u => u.id === id)).filter(Boolean) as User[],
        createdByInfo: users.find(u => u.id === t.createdBy),
    }));
  }, [tasks, jobOrders, users]);
  
  const columns = useMemo(() => getColumns(handleOpenDialog, promptDeleteTask), [tasks]);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');
  
  const availableJobOrders = useMemo(() => {
    return jobOrders.filter(jo => jo.status === 'In Progress');
  }, [jobOrders]);

  return (
    <div className="space-y-8">
      <PageHeader title="Tasks" description="Create, assign, and track all tasks across your jobs.">
        {tasksNotificationCount > 0 && (
          <Badge variant="outline" className="bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Open tasks assigned to you">
            <ClipboardList className="h-3.5 w-3.5 text-purple-600 animate-pulse" />
            <span>{tasksNotificationCount} Open Tasks</span>
          </Badge>
        )}
      </PageHeader>
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar
          filterColumn="description"
          onDelete={canBulkDelete ? promptBulkDelete : undefined}
          statuses={[
            { value: "Pending", label: "Pending" },
            { value: "In Progress", label: "In Progress" },
            { value: "Completed", label: "Completed" },
            { value: "Rejected", label: "Rejected" },
          ]}
        >
            <Button onClick={() => handleOpenDialog(null)} disabled={!canManageTasks} title={!canManageTasks ? "Permission required: Manage Operational Tasks" : "New Task"}>
              <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
              <span className="hidden lg:inline">New Task</span>
            </Button>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTask?.id ? "Edit Task" : "Create New Task"}</DialogTitle>
          </DialogHeader>
          {editingTask && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="job-order">Job Order</Label>
                <Popover open={jobOrderPopoverOpen} onOpenChange={setJobOrderPopoverOpen}>
                    <PopoverTrigger asChild>
                        <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={jobOrderPopoverOpen}
                            className="w-full justify-between"
                        >
                            <span className="truncate">
                                {editingTask.jobOrderId
                                    ? `#${jobOrders.find(jo => jo.id === editingTask.jobOrderId)?.jobOrderNumber}`
                                    : "Select a job order..."}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                            <CommandInput placeholder="Search job orders..." />
                            <CommandList>
                                <CommandEmpty>No in-progress jobs found.</CommandEmpty>
                                <CommandGroup>
                                    {availableJobOrders.map(jo => (
                                        <CommandItem
                                            key={jo.id}
                                            value={jo.jobOrderNumber}
                                            onSelect={() => handleJobOrderChange(jo.id)}
                                        >
                                            <Check
                                                className={cn(
                                                    "mr-2 h-4 w-4",
                                                    editingTask.jobOrderId === jo.id ? "opacity-100" : "opacity-0"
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
                  <Label htmlFor="description">Task Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Describe the task..."
                    value={editingTask.description || ""}
                    onChange={(e) => setEditingTask(prev => prev ? ({...prev, description: e.target.value}) : null)}
                    rows={3}
                  />
              </div>
               <div className="space-y-2">
                    <Label htmlFor="task-assignee">Assign To</Label>
                    <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full justify-between">
                                <span className="truncate">
                                    {editingTask.assignedToIds && editingTask.assignedToIds.length > 0
                                    ? editingTask.assignedToIds.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ')
                                    : "Select employees..."}
                                </span>
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                                <CommandInput placeholder="Search employees..." />
                                <CommandList>
                                    <CommandEmpty>No employees found.</CommandEmpty>
                                    <CommandGroup>
                                        {users.map(user => {
                                            const isSelected = editingTask.assignedToIds?.includes(user.id);
                                            return (
                                                <CommandItem
                                                    key={user.id}
                                                    onSelect={() => {
                                                        setEditingTask(prev => {
                                                            if (!prev) return null;
                                                            const newAssignedToIds = isSelected
                                                                ? prev.assignedToIds?.filter(id => id !== user.id)
                                                                : [...(prev.assignedToIds || []), user.id];
                                                            return { ...prev, assignedToIds: newAssignedToIds };
                                                        });
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                                    {user.name}
                                                </CommandItem>
                                            )
                                        })}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="due-date">Due Date</Label>
                        <Input
                            id="due-date"
                            type="date"
                            value={editingTask.dueDate ? format(new Date(editingTask.dueDate), 'yyyy-MM-dd') : ''}
                            onChange={(e) => setEditingTask(prev => prev ? { ...prev, dueDate: e.target.value } : null)}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="due-time">Due Time</Label>
                        <Input
                            id="due-time"
                            type="time"
                            value={dueTime}
                            onChange={(e) => setDueTime(e.target.value)}
                        />
                    </div>
                </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveTask}>Save Task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal for Single Task */}
      <AlertDialog open={!!taskToDelete} onOpenChange={(open) => { if (!open) setTaskToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move Task to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete Task: <span className="font-semibold text-foreground">{taskToDelete?.title || taskToDelete?.description}</span>?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> This task will be moved to the <strong>Deleted Log</strong>. You can view or restore it at any time from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setTaskToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                if (taskToDelete) {
                  const id = taskToDelete.id;
                  setTaskToDelete(null);
                  await handleDeleteTask(id);
                }
              }}
            >
              Confirm Delete (Move to Deleted Log)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Modal for Tasks */}
      <AlertDialog open={!!bulkTasksToDelete} onOpenChange={(open) => { if (!open) setBulkTasksToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move {bulkTasksToDelete?.length || 0} Tasks to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete the <span className="font-semibold text-foreground">{bulkTasksToDelete?.length || 0} selected tasks</span>?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> All selected tasks will be moved to the <strong>Deleted Log</strong>. You can review or restore them from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setBulkTasksToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                if (bulkTasksToDelete) {
                  const ids = bulkTasksToDelete;
                  setBulkTasksToDelete(null);
                  await handleBulkDelete(ids);
                }
              }}
            >
              Confirm Bulk Delete ({bulkTasksToDelete?.length || 0})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}

