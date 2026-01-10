
"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, Trash2, Save, Send } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { type Todo, type Subtask, type Note, AssetReport, Request } from "@/lib/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, updateDoc, doc, deleteDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { format, formatDistanceToNow } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./ui/command";
import { cn } from "@/lib/utils";
import { ChevronsUpDown, Check } from "lucide-react";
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
import { Separator } from "./ui/separator";
import { Badge } from "./ui/badge";

export function TodoSidebar({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { todos, addTodo, deleteTodo, updateTodo, note, setNote, updateNote, loggedInUser, assetReports, addAssetReport, requests, expenseCategories, users, addReminder, deleteAssetReport } = useSettings();
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoDescription, setNewTodoDescription] = useState("");
  const [newSubtaskText, setNewSubtaskText] = useState<{[key: string]: string}>({});
  const [notepadContent, setNotepadContent] = useState("");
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

  useEffect(() => {
    if (note) {
        setNotepadContent(note.content);
    } else {
        setNotepadContent("");
    }
  }, [note, open]);

  const handleSaveNote = async () => {
    if (!loggedInUser) return;
    
    if (note && notepadContent === note.content) {
        toast({ title: "No Changes", description: "Your note is already up to date." });
        return;
    }

    const noteData = {
        userId: loggedInUser.id,
        businessId: loggedInUser.businessId,
        content: notepadContent,
        updatedAt: new Date().toISOString()
    };
    
    if (note) {
        await updateNote(note.id, noteData);
    } else {
        if (notepadContent.trim() !== "") {
            const newNoteRef = await addDoc(collection(db, 'notes'), noteData);
            setNote({ id: newNoteRef.id, ...noteData });
        }
    }
    toast({ title: "Note Saved", description: "Your notes have been saved successfully." });
  };

  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTodoTitle.trim() === "" || !loggedInUser) return;
    
    try {
        const todoData: Omit<Todo, 'id' | 'businessId' | 'userId'> = {
            title: newTodoTitle,
            description: newTodoDescription,
            subtasks: [],
            createdAt: new Date().toISOString()
        };
        await addTodo(todoData);
        setNewTodoTitle("");
        setNewTodoDescription("");
    } catch (error) {
        toast({ title: "Error", description: "Could not add task.", variant: "destructive" });
    }
  };

  const handleAddSubtask = async (todoId: string) => {
    const text = newSubtaskText[todoId];
    if (!text || text.trim() === "") return;

    const todo = todos.find(t => t.id === todoId);
    if (!todo) return;

    const newSubtask: Subtask = {
        id: `sub_${Date.now()}`,
        text: text,
        completed: false
    };

    const updatedSubtasks = [...todo.subtasks, newSubtask];

    try {
        await updateTodo(todoId, { subtasks: updatedSubtasks });
        setNewSubtaskText(prev => ({...prev, [todoId]: ''}));
    } catch (error) {
        toast({ title: "Error", description: "Could not add subtask.", variant: "destructive" });
    }
  };

  const handleToggleSubtask = async (todoId: string, subtaskId: string) => {
    const todo = todos.find(t => t.id === todoId);
    if (!todo) return;

    const updatedSubtasks = todo.subtasks.map(sub => 
        sub.id === subtaskId ? { ...sub, completed: !sub.completed } : sub
    );

    try {
        await updateTodo(todoId, { subtasks: updatedSubtasks });
    } catch (error) {
        toast({ title: "Error", description: "Could not update subtask.", variant: "destructive" });
    }
  };
  
  const handleDeleteSubtask = async (todoId: string, subtaskId: string) => {
      const todo = todos.find(t => t.id === todoId);
      if (!todo) return;

      const updatedSubtasks = todo.subtasks.filter(sub => sub.id !== subtaskId);
      try {
        await updateTodo(todoId, { subtasks: updatedSubtasks });
      } catch (error) {
         toast({ title: "Error", description: "Could not delete subtask.", variant: "destructive" });
      }
  };

  const handleDeleteTodo = async (id: string) => {
     try {
        await deleteTodo(id);
    } catch (error) {
        toast({ title: "Error", description: "Could not delete task.", variant: "destructive" });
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
          <SheetTitle>Notes & Tasks</SheetTitle>
          <SheetDescription>
            Jot down notes and manage your to-do list.
          </SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="todo" className="flex-1 flex flex-col min-h-0">
            <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="todo">To-Do</TabsTrigger>
                <TabsTrigger value="notepad">Notepad</TabsTrigger>
                <TabsTrigger value="report">Report</TabsTrigger>
            </TabsList>
            <TabsContent value="todo" className="flex-1 flex flex-col min-h-0">
                 <ScrollArea className="flex-1 -mx-6 px-6 py-4">
                    <Accordion type="multiple" className="w-full">
                    {todos.map((todo) => {
                        const completedCount = todo.subtasks.filter(s => s.completed).length;
                        const totalCount = todo.subtasks.length;
                        const allCompleted = totalCount > 0 && completedCount === totalCount;

                        return (
                            <AccordionItem value={todo.id} key={todo.id}>
                                <div className="flex items-center gap-2">
                                    <AccordionTrigger className="flex-1">
                                        <div className="flex flex-col text-left">
                                            <span className={allCompleted ? "text-muted-foreground line-through" : ""}>{todo.title}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {totalCount > 0 ? `${completedCount} / ${totalCount} completed` : 'No sub-tasks'}
                                            </span>
                                        </div>
                                    </AccordionTrigger>
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                <AlertDialogDescription>This will permanently delete the task "{todo.title}".</AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction onClick={() => handleDeleteTodo(todo.id)}>Delete</AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                                <AccordionContent>
                                    {todo.description && <p className="text-sm text-muted-foreground pb-4">{todo.description}</p>}
                                    <div className="space-y-2">
                                        {todo.subtasks.map(subtask => (
                                            <div key={subtask.id} className="flex items-center gap-4">
                                                <Checkbox
                                                    id={subtask.id}
                                                    checked={subtask.completed}
                                                    onCheckedChange={() => handleToggleSubtask(todo.id, subtask.id)}
                                                />
                                                <Label htmlFor={subtask.id} className={`flex-1 text-sm ${subtask.completed ? "text-muted-foreground line-through" : ""}`}>
                                                    {subtask.text}
                                                </Label>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleDeleteSubtask(todo.id, subtask.id)}>
                                                    <Trash2 className="h-3 w-3 text-destructive/70"/>
                                                </Button>
                                            </div>
                                        ))}
                                        <form onSubmit={(e) => { e.preventDefault(); handleAddSubtask(todo.id); }} className="flex gap-2 pt-2">
                                            <Input 
                                                placeholder="New sub-task..."
                                                value={newSubtaskText[todo.id] || ""}
                                                onChange={(e) => setNewSubtaskText(prev => ({...prev, [todo.id]: e.target.value}))}
                                                className="h-8"
                                            />
                                            <Button type="submit" size="icon" className="h-8 w-8"><PlusCircle className="h-4 w-4"/></Button>
                                        </form>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        );
                    })}
                    </Accordion>
                     <div className="mt-6 pt-4 border-t">
                        <h4 className="font-medium mb-2 text-sm text-muted-foreground">Recent Tasks</h4>
                        <div className="space-y-2">
                             {todos.slice(0, 5).map(todo => (
                                <div key={`recent-${todo.id}`} className="p-2 border rounded-md text-sm">
                                    <p className="font-medium truncate">{todo.title}</p>
                                    <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(todo.createdAt), { addSuffix: true })}</p>
                                </div>
                            ))}
                            {todos.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No tasks yet.</p>}
                        </div>
                    </div>
                </ScrollArea>
                <div className="mt-auto pt-4 border-t">
                    <form onSubmit={handleAddTodo} className="space-y-4">
                        <h4 className="font-medium">Add New Task</h4>
                        <div className="space-y-2">
                            <Label htmlFor="new-todo-title">Title</Label>
                            <Input
                                id="new-todo-title"
                                value={newTodoTitle}
                                onChange={(e) => setNewTodoTitle(e.target.value)}
                                placeholder="e.g., Follow up with client"
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="new-todo-description">Description (Optional)</Label>
                            <Textarea
                                id="new-todo-description"
                                value={newTodoDescription}
                                onChange={(e) => setNewTodoDescription(e.target.value)}
                                placeholder="Add more details about the task..."
                                rows={2}
                            />
                        </div>
                        <Button type="submit" className="w-full">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Task
                        </Button>
                    </form>
                </div>
            </TabsContent>
            <TabsContent value="notepad" className="flex-1 flex flex-col min-h-0">
                <Textarea
                    placeholder="Start typing your notes here..."
                    className="flex-1 resize-none w-full h-full text-base"
                    value={notepadContent}
                    onChange={(e) => setNotepadContent(e.target.value)}
                />
                 <div className="pt-2">
                    <Button onClick={handleSaveNote} className="w-full">
                        <Save className="mr-2 h-4 w-4" />
                        Save Note
                    </Button>
                </div>
                 <div className="mt-4 pt-4 border-t">
                    <h4 className="font-medium mb-2 text-sm text-muted-foreground">Recent Note</h4>
                    {note ? (
                        <div className="p-2 border rounded-md text-sm">
                            <p className="whitespace-pre-wrap truncate line-clamp-3">{note.content}</p>
                            <p className="text-xs text-muted-foreground text-right mt-1">
                                Last saved {formatDistanceToNow(new Date(note.updatedAt), { addSuffix: true })}
                            </p>
                        </div>
                    ) : (
                         <p className="text-xs text-muted-foreground text-center py-4">No notes saved yet.</p>
                    )}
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
