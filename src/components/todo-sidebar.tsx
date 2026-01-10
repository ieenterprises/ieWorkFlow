
"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, Trash2, Save } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { type Todo, type Subtask, type Note, AssetReport, Request } from "@/lib/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, updateDoc, doc, deleteDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Card, CardContent } from "./ui/card";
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
import { ChevronsUpDown, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./ui/command";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { cn } from "@/lib/utils";
import { Send } from "lucide-react";
import { Separator } from "./ui/separator";
import { formatDistanceToNow } from "date-fns";

export function TodoSidebar({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { 
    todos, 
    notes,
    loggedInUser,
    assetReports,
    addAssetReport, 
    requests, 
    expenseCategories,
    users, 
    addReminder,
    deleteAssetReport,
    addTodo,
    updateTodo,
    deleteTodo,
    addNote,
    deleteNote,
    setNotes
  } = useSettings();
  
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoDescription, setNewTodoDescription] = useState("");
  const [newSubtaskText, setNewSubtaskText] = useState<{[key: string]: string}>({});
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

  const handleAddTodoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTodoTitle.trim() === "") return;
    try {
        await addTodo({
            title: newTodoTitle,
            description: newTodoDescription,
            subtasks: [],
            createdAt: new Date().toISOString()
        });
        setNewTodoTitle("");
        setNewTodoDescription("");
    } catch(error) {
        toast({ title: "Error", description: "Could not add task.", variant: "destructive" });
    }
  };

  const handleAddSubtaskSubmit = async (todoId: string) => {
    const text = newSubtaskText[todoId];
    if (!text || text.trim() === "") return;

    const todo = todos.find(t => t.id === todoId);
    if (!todo) return;

    const newSubtask: Subtask = {
        id: `sub_${Date.now()}`,
        text: text,
        completed: false
    };

    try {
        await updateTodo(todoId, { subtasks: [...todo.subtasks, newSubtask] });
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
    await updateTodo(todoId, { subtasks: updatedSubtasks });
  };
  
  const handleDeleteSubtask = async (todoId: string, subtaskId: string) => {
      const todo = todos.find(t => t.id === todoId);
      if (!todo) return;
      const updatedSubtasks = todo.subtasks.filter(sub => sub.id !== subtaskId);
      await updateTodo(todoId, { subtasks: updatedSubtasks });
  };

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
                                                <AlertDialogAction onClick={() => deleteTodo(todo.id)}>Delete</AlertDialogAction>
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
                                        <form onSubmit={(e) => { e.preventDefault(); handleAddSubtaskSubmit(todo.id); }} className="flex gap-2 pt-2">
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
                    <form onSubmit={handleAddTodoSubmit} className="space-y-4">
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
                <ScrollArea className="flex-1 -mx-6 px-6 py-4">
                    <div className="space-y-3">
                        {notes.map(note => (
                            <Card key={note.id} className="relative group">
                                <CardContent className="p-4 whitespace-pre-wrap text-sm">
                                    {note.content}
                                </CardContent>
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    className="absolute top-2 right-2 h-7 w-7 text-muted-foreground opacity-0 group-hover:opacity-100"
                                    onClick={() => deleteNote(note.id)}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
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
