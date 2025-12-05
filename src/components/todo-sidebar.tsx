"use client";

import { useState, useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, Trash2, Save } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { type Todo, type Subtask, type Note } from "@/lib/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, updateDoc, doc, deleteDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

export function TodoSidebar({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { todos, note, setNote, loggedInUser } = useSettings();
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoDescription, setNewTodoDescription] = useState("");
  const [newSubtaskText, setNewSubtaskText] = useState<{[key: string]: string}>({});
  const [notepadContent, setNotepadContent] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (note) {
        setNotepadContent(note.content);
    } else {
        setNotepadContent(""); // Clear notepad if there's no note from DB
    }
  }, [note, open]); // Also trigger on `open` to reset when sidebar re-opens

  const handleSaveNote = async () => {
    if (!loggedInUser) return;
    
    // Prevent saving if content hasn't changed
    if (note && notepadContent === note.content) {
        toast({ title: "No Changes", description: "Your note is already up to date." });
        return;
    }

    if (note) { // If a note exists, update it
        await updateDoc(doc(db, 'notes', note.id), {
            content: notepadContent,
            updatedAt: new Date().toISOString()
        });
    } else { // If no note exists, create a new one
        if (notepadContent.trim() !== "") {
            const newNoteData: Omit<Note, 'id'> = {
                userId: loggedInUser.id,
                businessId: loggedInUser.businessId,
                content: notepadContent,
                updatedAt: new Date().toISOString()
            };
            const newNoteRef = await addDoc(collection(db, 'notes'), newNoteData);
            setNote({ id: newNoteRef.id, ...newNoteData }); // Update context state
        }
    }
    toast({ title: "Note Saved", description: "Your notes have been saved successfully." });
  };

  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTodoTitle.trim() === "" || !loggedInUser) return;
    
    try {
        const todoData: Omit<Todo, 'id'> = {
            userId: loggedInUser.id,
            businessId: loggedInUser.businessId,
            title: newTodoTitle,
            description: newTodoDescription,
            subtasks: [],
            createdAt: new Date().toISOString()
        };
        await addDoc(collection(db, 'todos'), todoData);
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
        await updateDoc(doc(db, 'todos', todoId), { subtasks: updatedSubtasks });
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
        await updateDoc(doc(db, 'todos', todoId), { subtasks: updatedSubtasks });
    } catch (error) {
        toast({ title: "Error", description: "Could not update subtask.", variant: "destructive" });
    }
  };
  
  const handleDeleteSubtask = async (todoId: string, subtaskId: string) => {
      const todo = todos.find(t => t.id === todoId);
      if (!todo) return;

      const updatedSubtasks = todo.subtasks.filter(sub => sub.id !== subtaskId);
      try {
        await updateDoc(doc(db, 'todos', todoId), { subtasks: updatedSubtasks });
      } catch (error) {
         toast({ title: "Error", description: "Could not delete subtask.", variant: "destructive" });
      }
  };

  const handleDeleteTodo = async (id: string) => {
     try {
        await deleteDoc(doc(db, 'todos', id));
    } catch (error) {
        toast({ title: "Error", description: "Could not delete task.", variant: "destructive" });
    }
  };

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
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="todo">To-Do List</TabsTrigger>
                <TabsTrigger value="notepad">Notepad</TabsTrigger>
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
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                        onClick={() => handleDeleteTodo(todo.id)}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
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
                    {todos.length === 0 && (
                        <div className="text-center text-muted-foreground py-10">
                            <p>No tasks yet. Add one below!</p>
                        </div>
                    )}
                    </Accordion>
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
            </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
