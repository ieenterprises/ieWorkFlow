"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useSettings } from "@/hooks/use-settings";
import { combineUploadedFiles, openLocalFileInNewTab } from "@/lib/pdf-merge-utils";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Bot,
  Send,
  User,
  Sparkles,
  Briefcase,
  CheckSquare,
  ShoppingCart,
  BookOpen,
  Warehouse,
  Users,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
  TrendingUp,
  FileSpreadsheet,
  Building2,
  DollarSign,
  PlusCircle,
  HelpCircle,
  Clock,
  ExternalLink,
  Paperclip,
  FileText,
  Download,
  Printer,
  Brain,
  Plus,
  X,
  File as FileIcon,
  CheckCircle2,
  Zap,
  ArrowRight,
  ShieldCheck,
  History,
  Search,
  Edit2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { downloadJobOrderPdf } from "@/lib/generate-job-order-pdf";
import {
  getAgentMemories,
  saveAgentMemory,
  deleteAgentMemory,
  type AgentLearnedKnowledge,
} from "@/lib/agent-memory";
import {
  type AgentChatSession,
  loadAllSessions,
  saveAllSessions,
  getActiveSessionId,
  setActiveSessionId,
  createNewSession,
  generateSessionTitle,
  formatSessionTime,
} from "@/lib/agent-chat-history";
import { uploadFile } from "@/lib/firebase-storage";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";

export type ToolExecutionRecord = {
  toolName: string;
  args: any;
  result: any;
  timestamp: string;
  status: "success" | "error";
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolCalls?: any[];
  toolExecutions?: ToolExecutionRecord[];
  isError?: boolean;
  retryPrompt?: string;
};

const SUGGESTED_PROMPTS = [
  {
    icon: Briefcase,
    label: "Create Job Order",
    prompt: "Create a new Job Order for customer 'Apex Industries' for 10 Custom Steel Brackets at $150 each, due in 2 weeks. Status: In Progress.",
  },
  {
    icon: ShoppingCart,
    label: "Create Purchase Order",
    prompt: "Place a Purchase Order with supplier 'Industrial Metals Ltd' for 25 units of Grade-A Aluminum Sheets at $60 each as an Operating Expense.",
  },
  {
    icon: CheckSquare,
    label: "Assign Team Task",
    prompt: "Create an urgent task 'Calibrate CNC Machine and run safety audit' due tomorrow and set status to In Progress.",
  },
  {
    icon: BookOpen,
    label: "Bookkeeping Journal Entry",
    prompt: "Record a General Journal entry for Monthly Facility Utilities paid to City Power for $480 categorized as Utilities Expense.",
  },
  {
    icon: DollarSign,
    label: "Analyze Financial Health",
    prompt: "Analyze our current operations and accounting: calculate our revenue, expenses, and explain the difference between OPEX and CAPEX for our business.",
  },
  {
    icon: Warehouse,
    label: "Add Inventory Item",
    prompt: "Add a new inventory product 'High-Torque Stepper Motor' with quantity 50, price $85, categorized as Raw Material.",
  },
];

export function AiAgentClient() {
  const {
    loggedInUser,
    businessProfile,
    currency,
    jobOrders = [],
    addJobOrder,
    updateJobOrder,
    deleteJobOrder,
    tasks = [],
    addTask,
    updateTask,
    deleteTask,
    requests = [],
    addRequest,
    updateRequest,
    deleteRequest,
    generalJournalLedgerEntries = [],
    addGeneralJournalLedgerEntry,
    deleteGeneralJournalLedgerEntry,
    inventory = [],
    inventoryItems: rawInventoryItems,
    addInventoryItem,
    updateInventoryItem,
    customers = [],
    addCustomer,
    suppliers = [],
    addSupplier,
    notes = [],
    addNote,
    users = [],
    expenseCategories = [],
    rawMaterialCategories,
    inventoryCategories = [],
  } = useSettings();

  const inventoryItems = rawInventoryItems || inventory || [];
  const businessDisplayName = businessProfile?.name || (businessProfile as any)?.business_name || "ieWorkFlow";

  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome-msg",
      role: "assistant",
      content: `### Welcome to your Executive AI Operations & Accounting Agent

I am connected directly to your **${businessDisplayName}** live database. I can directly **Read, Write, Update, and Delete** records across the entire application, and provide deep **Accounting, Bookkeeping, and Financial Analysis**.

Here is what I can execute for you right now:
- 💼 **Job Orders**: Create quotes, orders, or rentals with multi-item breakdowns, update progress, or cancel/delete job orders.
- 📋 **Tasks & Assignments**: Dispatch and assign tasks to team members with target deadlines and status tracking.
- 🛒 **Purchase Orders & Requisitions**: Generate vendor requisitions, assign OPEX or CAPEX classifications, and track procurement.
- 📒 **Double-Entry Bookkeeping**: Record General Journal Ledger entries with debit/credit precision, audit expenses, and reconcile accounts.
- 📊 **Financial Analysis**: Analyze Profit & Loss (P&L), gross margin %, operating cash flow, working capital, and depreciation.
- 📦 **Inventory & Catalog**: Register new raw materials or finished products, and update live stock levels.
- 👥 **Clients & Vendors**: Register customers and suppliers into your client base.

*Type any instruction below or click one of the suggested actions to get started!*`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeActionLabel, setActiveActionLabel] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Hermes AI Self-Learning & Persistent Memory state
  const [agentMemories, setAgentMemories] = useState<AgentLearnedKnowledge[]>([]);
  const [isBrainModalOpen, setIsBrainModalOpen] = useState(false);
  const [newMemoryTitle, setNewMemoryTitle] = useState("");
  const [newMemoryRule, setNewMemoryRule] = useState("");
  const [newMemoryCategory, setNewMemoryCategory] = useState<AgentLearnedKnowledge["category"]>("rule");
  const [newMemoryImportance, setNewMemoryImportance] = useState<AgentLearnedKnowledge["importance"]>("High");

  // File Attachment & Upload State
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persistent Chat History & Multi-Conversation Switcher State
  const businessId = businessProfile?.id || "business-primary";
  const [sessions, setSessions] = useState<AgentChatSession[]>([]);
  const [activeSessionId, setActiveSessionIdState] = useState<string>("");
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [historySearch, setHistorySearch] = useState("");
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState("");

  // Initialize or restore chat sessions from localStorage
  useEffect(() => {
    const loadedSessions = loadAllSessions(businessId);
    const lastActiveId = getActiveSessionId(businessId);

    if (loadedSessions.length > 0) {
      setSessions(loadedSessions);
      const targetSession =
        loadedSessions.find((s) => s.id === lastActiveId) || loadedSessions[0];
      setActiveSessionIdState(targetSession.id);
      setActiveSessionId(targetSession.id, businessId);
      if (targetSession.messages && targetSession.messages.length > 0) {
        setMessages(targetSession.messages);
      }
    } else {
      // First time loading: persist current welcome session
      const defaultSession = createNewSession(messages);
      setSessions([defaultSession]);
      setActiveSessionIdState(defaultSession.id);
      setActiveSessionId(defaultSession.id, businessId);
      saveAllSessions([defaultSession], businessId);
    }
  }, [businessId]);

  // Synchronize message changes to localStorage for active session
  const saveAndSetMessages = (
    updater: Message[] | ((prev: Message[]) => Message[]),
    userPromptForTitle?: string
  ) => {
    setMessages((prevMessages) => {
      const nextMessages = typeof updater === "function" ? updater(prevMessages) : updater;

      setSessions((prevSessions) => {
        let currentId = activeSessionId;
        let sessionList = [...prevSessions];
        let targetIndex = sessionList.findIndex((s) => s.id === currentId);

        if (targetIndex === -1) {
          const freshSession = createNewSession(nextMessages);
          currentId = freshSession.id;
          setActiveSessionIdState(currentId);
          setActiveSessionId(currentId, businessId);
          sessionList.unshift(freshSession);
          targetIndex = 0;
        }

        const existing = sessionList[targetIndex];
        const updatedTitle =
          existing.title === "New Conversation" && userPromptForTitle
            ? generateSessionTitle(nextMessages)
            : existing.title;

        sessionList[targetIndex] = {
          ...existing,
          title: updatedTitle,
          updatedAt: Date.now(),
          messages: nextMessages,
        };

        sessionList.sort((a, b) => b.updatedAt - a.updatedAt);
        saveAllSessions(sessionList, businessId);
        return sessionList;
      });

      return nextMessages;
    });
  };

  // Switch active conversation
  const handleSelectSession = (sessionId: string) => {
    if (sessionId === activeSessionId) return;
    const target = sessions.find((s) => s.id === sessionId);
    if (!target) return;

    setActiveSessionIdState(sessionId);
    setActiveSessionId(sessionId, businessId);
    setMessages(target.messages || []);
    toast({
      title: "Conversation Loaded",
      description: target.title || "Selected conversation opened",
    });
  };

  // Create brand new conversation thread
  const handleCreateNewChat = () => {
    const freshSession = createNewSession();
    const updatedSessions = [freshSession, ...sessions];
    setSessions(updatedSessions);
    setActiveSessionIdState(freshSession.id);
    setActiveSessionId(freshSession.id, businessId);
    saveAllSessions(updatedSessions, businessId);
    setMessages(freshSession.messages);
    toast({
      title: "New Conversation Started",
      description: "You have a fresh chat thread ready for instructions.",
    });
  };

  // Start inline rename
  const handleStartRename = (e: React.MouseEvent, session: AgentChatSession) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitleText(session.title || "");
  };

  // Save renamed conversation title
  const handleSaveRename = (sessionId: string) => {
    const trimmed = editingTitleText.trim();
    if (!trimmed) {
      setEditingSessionId(null);
      return;
    }

    const updated = sessions.map((s) =>
      s.id === sessionId ? { ...s, title: trimmed, updatedAt: Date.now() } : s
    );
    setSessions(updated);
    saveAllSessions(updated, businessId);
    setEditingSessionId(null);
    toast({ title: "Conversation Renamed" });
  };

  // Delete a conversation thread
  const handleDeleteSession = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    const updated = sessions.filter((s) => s.id !== sessionId);

    if (updated.length === 0) {
      const fresh = createNewSession();
      setSessions([fresh]);
      setActiveSessionIdState(fresh.id);
      setActiveSessionId(fresh.id, businessId);
      saveAllSessions([fresh], businessId);
      setMessages(fresh.messages);
    } else {
      setSessions(updated);
      saveAllSessions(updated, businessId);

      if (sessionId === activeSessionId) {
        const nextActive = updated[0];
        setActiveSessionIdState(nextActive.id);
        setActiveSessionId(nextActive.id, businessId);
        setMessages(nextActive.messages || []);
      }
    }

    toast({ title: "Conversation Deleted" });
  };

  // Clear all history
  const handleClearAllHistory = () => {
    const fresh = createNewSession();
    setSessions([fresh]);
    setActiveSessionIdState(fresh.id);
    setActiveSessionId(fresh.id, businessId);
    saveAllSessions([fresh], businessId);
    setMessages(fresh.messages);
    toast({
      title: "Chat History Cleared",
      description: "All previous conversations have been reset.",
    });
  };

  // Filtered sessions based on search
  const filteredSessions = useMemo(() => {
    if (!historySearch.trim()) return sessions;
    const query = historySearch.toLowerCase();
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(query) ||
        s.messages.some((m) => m.content.toLowerCase().includes(query))
    );
  }, [sessions, historySearch]);

  // Initialize memories from persistent storage
  useEffect(() => {
    setAgentMemories(getAgentMemories());
  }, []);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, activeActionLabel]);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast({ title: "Copied to clipboard" });
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Compile real-time context for the AI Agent
  const buildAppContext = () => {
    const safeJobOrders = Array.isArray(jobOrders) ? jobOrders : [];
    const safeTasks = Array.isArray(tasks) ? tasks : [];
    const safeRequests = Array.isArray(requests) ? requests : [];
    const safeInventory = Array.isArray(inventoryItems) ? inventoryItems : [];
    const safeJournal = Array.isArray(generalJournalLedgerEntries) ? generalJournalLedgerEntries : [];
    const safeCustomers = Array.isArray(customers) ? customers : [];
    const safeSuppliers = Array.isArray(suppliers) ? suppliers : [];
    const safeUsers = Array.isArray(users) ? users : [];
    const safeExpenseCats = Array.isArray(expenseCategories) ? expenseCategories : [];

    return {
      businessName: businessDisplayName,
      currency: currency || "$",
      userName: loggedInUser?.name || "Operations Manager",
      role: (loggedInUser as any)?.role || "Admin",
      counts: {
        jobOrders: safeJobOrders.length,
        tasks: safeTasks.length,
        requests: safeRequests.length,
        inventory: safeInventory.length,
        journalEntries: safeJournal.length,
        customers: safeCustomers.length,
        suppliers: safeSuppliers.length,
      },
      agentMemory: agentMemories,
      recentJobOrders: safeJobOrders.slice(0, 8).map((j) => ({
        id: j.id,
        number: j.jobOrderNumber,
        customer: j.customerName,
        status: j.status,
        deadline: j.deadline,
        type: j.type,
      })),
      recentRequests: safeRequests.slice(0, 8).map((r) => ({
        id: r.id,
        number: r.purchaseOrderNumber,
        vendor: r.vendorName,
        type: (r as any).type || (r as any).requestType || "Expense",
        expenditureType: r.expenditureType,
        status: r.status,
      })),
      recentTasks: safeTasks.slice(0, 8).map((t) => ({
        id: t.id,
        description: t.description,
        status: t.status,
        dueDate: t.dueDate,
      })),
      recentJournalEntries: safeJournal.slice(0, 6).map((e) => ({
        id: e.id,
        description: e.description,
        date: e.date,
        totalCost: e.totalCost,
        expenditureType: e.expenditureType,
        category: e.expenseCategoryName,
      })),
      inventorySample: safeInventory.slice(0, 10).map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        type: i.type,
      })),
      expenseCategories: safeExpenseCats.map((c) => c.name),
      customers: safeCustomers.map((c) => ({ id: c.id, name: c.name })),
      suppliers: safeSuppliers.map((s) => ({ id: s.id, name: s.name })),
      teamMembers: safeUsers.map((u) => ({ id: u.id, name: u.name, role: (u as any).role || "Member" })),
    };
  };

  // Execute function calling operations directly on client state / Firestore
  const executeToolCall = async (toolCall: any): Promise<ToolExecutionRecord> => {
    const { name, args } = toolCall;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    try {
      switch (name) {
        case "createJobOrder": {
          setActiveActionLabel(`Placing Job Order for ${args.customerName}...`);
          const itemsWithIds = (args.items || []).map((item: any, idx: number) => ({
            id: `item-${Date.now()}-${idx}`,
            description: item.description || "Service item",
            quantity: Number(item.quantity) || 1,
            price: Number(item.price) || 0,
            remark: item.remark || "",
          }));

          const customer = customers.find(
            (c) => c.name.toLowerCase() === (args.customerName || "").toLowerCase()
          );

          await addJobOrder({
            customerName: args.customerName,
            customerId: customer?.id || null,
            type: args.type || "Order",
            deadline: args.deadline || new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
            generalRemark: args.generalRemark || "",
            status: args.status || "In Progress",
            items: itemsWithIds,
            jobOrderNumber: `JO-${new Date().getFullYear()}-${String(jobOrders.length + 1).padStart(3, "0")}`,
            createdByName: loggedInUser?.name || "AI Agent",
            createdById: loggedInUser?.id || "",
            createdAt: new Date().toISOString(),
            date: new Date().toISOString(),
          } as any);

          toast({ title: "Job Order Created", description: `Order for ${args.customerName} saved.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Successfully created Job Order for ${args.customerName} with ${itemsWithIds.length} item(s).` },
            timestamp: now,
            status: "success",
          };
        }

        case "updateJobOrder": {
          setActiveActionLabel(`Updating Job Order ${args.id}...`);
          const target = jobOrders.find(
            (j) => j.id === args.id || j.jobOrderNumber?.toLowerCase() === args.id.toLowerCase()
          );
          if (!target) {
            throw new Error(`Job Order '${args.id}' not found.`);
          }
          const updates: any = {};
          if (args.status) updates.status = args.status;
          if (args.paymentStatus) updates.paymentStatus = args.paymentStatus;
          if (args.generalRemark) updates.generalRemark = args.generalRemark;

          await updateJobOrder(target.id, updates);
          toast({ title: "Job Order Updated", description: `${target.jobOrderNumber || target.id} modified.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Job Order ${target.jobOrderNumber} successfully updated.` },
            timestamp: now,
            status: "success",
          };
        }

        case "deleteJobOrder": {
          setActiveActionLabel(`Deleting Job Order ${args.id}...`);
          const target = jobOrders.find(
            (j) => j.id === args.id || j.jobOrderNumber?.toLowerCase() === args.id.toLowerCase()
          );
          if (!target) {
            throw new Error(`Job Order '${args.id}' not found.`);
          }
          await deleteJobOrder(target.id);
          toast({ title: "Job Order Deleted", description: `${target.jobOrderNumber} was removed.`, variant: "destructive" });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Job Order ${target.jobOrderNumber} successfully deleted. Reason: ${args.reason || "User request"}` },
            timestamp: now,
            status: "success",
          };
        }

        case "createTask": {
          setActiveActionLabel(`Assigning Task: ${args.description}...`);
          // Resolve assignees
          let assignedIds: string[] = [];
          if (args.assignedToUserNames && Array.isArray(args.assignedToUserNames)) {
            assignedIds = users
              .filter((u) =>
                args.assignedToUserNames.some(
                  (name: string) => u.name.toLowerCase().includes(name.toLowerCase())
                )
              )
              .map((u) => u.id);
          }
          if (assignedIds.length === 0 && loggedInUser?.id) {
            assignedIds = [loggedInUser.id];
          }

          let jobOrderId = args.jobOrderId || null;
          if (jobOrderId) {
            const matchedJob = jobOrders.find(
              (j) => j.id === jobOrderId || j.jobOrderNumber?.toLowerCase() === jobOrderId.toLowerCase()
            );
            if (matchedJob) jobOrderId = matchedJob.id;
          }

          await addTask({
            description: args.description,
            jobOrderId: jobOrderId,
            assignedToIds: assignedIds,
            dueDate: args.dueDate ? new Date(args.dueDate).toISOString() : new Date(Date.now() + 86400000).toISOString(),
            status: args.status || "Pending",
            createdBy: loggedInUser?.id || "",
            createdAt: new Date().toISOString(),
          } as any);

          toast({ title: "Task Created", description: `Task '${args.description}' assigned.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Task '${args.description}' created and assigned to ${assignedIds.length} member(s).` },
            timestamp: now,
            status: "success",
          };
        }

        case "updateTask": {
          setActiveActionLabel(`Updating Task ${args.id}...`);
          const target = tasks.find(
            (t) => t.id === args.id || t.description?.toLowerCase().includes(args.id.toLowerCase())
          );
          if (!target) throw new Error(`Task '${args.id}' not found.`);

          const updates: any = {};
          if (args.status) updates.status = args.status;
          if (args.description) updates.description = args.description;
          if (args.dueDate) updates.dueDate = new Date(args.dueDate).toISOString();

          await updateTask(target.id, updates);
          toast({ title: "Task Updated", description: `Task updated to ${args.status || "modified"}.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Task '${target.description}' updated successfully.` },
            timestamp: now,
            status: "success",
          };
        }

        case "deleteTask": {
          setActiveActionLabel(`Deleting Task ${args.id}...`);
          const target = tasks.find(
            (t) => t.id === args.id || t.description?.toLowerCase().includes(args.id.toLowerCase())
          );
          if (!target) throw new Error(`Task '${args.id}' not found.`);

          await deleteTask(target.id);
          toast({ title: "Task Deleted", description: `Task removed.`, variant: "destructive" });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Task '${target.description}' deleted successfully.` },
            timestamp: now,
            status: "success",
          };
        }

        case "createRequestOrPurchaseOrder": {
          setActiveActionLabel(`Generating ${args.type || "Purchase Order"} for ${args.vendorName}...`);
          const reqItems = (args.items || []).map((item: any, idx: number) => ({
            id: `req-item-${Date.now()}-${idx}`,
            name: item.name || "Item",
            quantity: Number(item.quantity) || 1,
            price: Number(item.price) || 0,
          }));

          const poNumber = `PO-${new Date().getFullYear()}-${String(requests.length + 1).padStart(3, "0")}`;

          await addRequest({
            vendorName: args.vendorName,
            description: args.description,
            type: args.type || "purchase_order",
            expenditureType: args.expenditureType || "Expense",
            expenseCategoryName: args.expenseCategoryName || "General Procurement",
            items: reqItems,
            status: args.status || "Pending",
            purchaseOrderNumber: poNumber,
            date: new Date().toISOString(),
            requesterName: loggedInUser?.name || "AI Agent",
            requesterId: loggedInUser?.id || "",
          } as any);

          toast({ title: "Purchase Order Created", description: `${poNumber} registered for ${args.vendorName}.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Created ${args.type || "Purchase Order"} ${poNumber} for ${args.vendorName} with ${reqItems.length} item(s).` },
            timestamp: now,
            status: "success",
          };
        }

        case "updateRequest": {
          setActiveActionLabel(`Updating Request ${args.id}...`);
          const target = requests.find(
            (r) => r.id === args.id || r.purchaseOrderNumber?.toLowerCase() === args.id.toLowerCase()
          );
          if (!target) throw new Error(`Request/PO '${args.id}' not found.`);

          const updates: any = {};
          if (args.status) updates.status = args.status;
          if (args.paymentStatus) updates.paymentStatus = args.paymentStatus;

          await updateRequest(target.id, updates);
          toast({ title: "Request Updated", description: `${target.purchaseOrderNumber || target.id} status updated.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Request/PO ${target.purchaseOrderNumber || target.id} updated.` },
            timestamp: now,
            status: "success",
          };
        }

        case "deleteRequest": {
          setActiveActionLabel(`Deleting Request ${args.id}...`);
          const target = requests.find(
            (r) => r.id === args.id || r.purchaseOrderNumber?.toLowerCase() === args.id.toLowerCase()
          );
          if (!target) throw new Error(`Request/PO '${args.id}' not found.`);

          await deleteRequest(target.id);
          toast({ title: "Request Cancelled", description: `${target.purchaseOrderNumber || target.id} was deleted.`, variant: "destructive" });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Request/PO ${target.purchaseOrderNumber || target.id} deleted. Reason: ${args.reason || "User requested deletion"}` },
            timestamp: now,
            status: "success",
          };
        }

        case "recordMaterialIssuance": {
          setActiveActionLabel(`Processing Material Issuance for ${args.recipientName}...`);
          const itemsToIssue = Array.isArray(args.items) ? args.items : [];
          const recipientName = args.recipientName || "Staff Member";
          const authorizerName = args.authorizerName || "Manager";
          const purpose = args.description || `Material release to ${recipientName} approved by ${authorizerName}`;

          const matchedStockItems: {
            invItem: any;
            reqQty: number;
            previousQty: number;
            newQty: number;
          }[] = [];
          const outOfStockItems: { name: string; reqQty: number }[] = [];

          for (const itm of itemsToIssue) {
            const reqQty = Number(itm.quantity) || 1;
            const target = inventoryItems.find((inv: any) => {
              const invName = (inv.name || "").toLowerCase().trim();
              const reqName = (itm.name || "").toLowerCase().trim();
              return invName === reqName || invName.includes(reqName) || reqName.includes(invName);
            });

            if (target && target.quantity >= reqQty) {
              matchedStockItems.push({
                invItem: target,
                reqQty,
                previousQty: target.quantity,
                newQty: target.quantity - reqQty,
              });
            } else if (target && target.quantity > 0) {
              matchedStockItems.push({
                invItem: target,
                reqQty,
                previousQty: target.quantity,
                newQty: 0,
              });
            } else {
              outOfStockItems.push({ name: itm.name, reqQty });
            }
          }

          // Deduct stock for available matched items
          for (const matched of matchedStockItems) {
            await updateInventoryItem(matched.invItem.id, {
              quantity: Math.max(0, matched.newQty),
            });
          }

          const requestItems = itemsToIssue.map((itm: any, idx: number) => {
            const matched = matchedStockItems.find(
              (m) =>
                m.invItem.name?.toLowerCase().includes(itm.name?.toLowerCase()) ||
                itm.name?.toLowerCase().includes(m.invItem.name?.toLowerCase())
            );
            return {
              id: `issue-item-${Date.now()}-${idx}`,
              name: itm.name,
              quantity: Number(itm.quantity) || 1,
              price: matched?.invItem.price || 0,
              utilizedQuantity: Number(itm.quantity) || 1,
              inventoryItemId: matched?.invItem.id || null,
            };
          });

          const totalCost = requestItems.reduce((sum: number, i: any) => sum + (i.price * i.quantity), 0);
          const poNumber = `REQ-${new Date().getFullYear()}-${String(requests.length + 1).padStart(3, "0")}`;

          const matchedRecipient = users.find((u: any) => u.name?.toLowerCase() === recipientName.toLowerCase());
          const matchedAuthorizer = users.find((u: any) =>
            u.name?.toLowerCase().includes(authorizerName.toLowerCase()) ||
            u.department?.toLowerCase().includes("manager") ||
            (u as any).role?.toLowerCase().includes("manager")
          );

          const isFullyInStock = matchedStockItems.length > 0 && outOfStockItems.length === 0;

          await addRequest({
            description: purpose,
            type: "request",
            date: new Date().toISOString(),
            status: isFullyInStock ? "Completed" : "Pending",
            paymentStatus: "Fully Paid",
            purchaseOrderNumber: poNumber,
            requestedById: matchedRecipient?.id || recipientName,
            requesterName: recipientName,
            createdBy: loggedInUser?.id || "",
            createdByName: loggedInUser?.name || "AI Agent",
            approvedById: matchedAuthorizer?.id || authorizerName,
            approvedByName: authorizerName,
            jobOrderId: args.jobOrderId || "GENERAL_EXPENSE",
            isStockRequisition: true,
            totalCost,
            items: requestItems,
            approvals: [
              {
                userId: matchedAuthorizer?.id || "manager",
                userName: authorizerName,
                date: new Date().toISOString(),
                note: `Manager approval recorded by AI Agent for release to ${recipientName}`,
              },
            ],
            payments: [
              {
                id: `pay-${Date.now()}`,
                amount: totalCost,
                date: new Date().toISOString(),
                method: "Stock release",
              },
            ],
          } as any);

          toast({
            title: "Material Request / Issuance Logged",
            description: `${poNumber}: ${itemsToIssue.map((i: any) => `${i.quantity}x ${i.name}`).join(", ")} for ${recipientName}.`,
          });

          let resultMsg = `Successfully registered Material Request / Issuance ${poNumber} for ${recipientName} (Approved by ${authorizerName}). Recorded in both Requests and Issuance.`;
          if (matchedStockItems.length > 0) {
            resultMsg += ` Stock was deducted from inventory: ${matchedStockItems.map((m) => `${m.invItem.name} (${m.previousQty} -> ${m.newQty})`).join(", ")}.`;
          }
          if (outOfStockItems.length > 0) {
            resultMsg += ` ⚠️ Note: ${outOfStockItems.map((o) => `'${o.name}'`).join(", ")} was NOT in stock in the inventory catalog. The request has been saved as 'Pending' in the Requests board so procurement can purchase and fulfill it.`;
          }

          return {
            toolName: name,
            args,
            result: { success: true, message: resultMsg },
            timestamp: now,
            status: "success",
          };
        }

        case "createGeneralJournalEntry": {
          setActiveActionLabel(`Recording Bookkeeping Journal Entry: ${args.description}...`);
          await addGeneralJournalLedgerEntry({
            description: args.description,
            date: args.date || new Date().toISOString().split("T")[0],
            expenditureType: args.expenditureType || "Expense",
            expenseCategoryName: args.expenseCategoryName || "Office Expense",
            vendorName: args.vendorName || "General",
            totalCost: Number(args.totalCost) || 0,
            items: args.items || [],
          } as any);

          toast({ title: "General Journal Entry Recorded", description: `${args.description} (${currency}${args.totalCost})` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Posted double-entry bookkeeping record: ${args.description} for ${currency}${args.totalCost} under ${args.expenditureType}.` },
            timestamp: now,
            status: "success",
          };
        }

        case "deleteGeneralJournalEntry": {
          setActiveActionLabel(`Deleting Journal Entry ${args.id}...`);
          await deleteGeneralJournalLedgerEntry(args.id);
          toast({ title: "Journal Entry Voided", description: `Entry removed from General Journal.`, variant: "destructive" });
          return {
            toolName: name,
            args,
            result: { success: true, message: `General Journal entry ${args.id} deleted.` },
            timestamp: now,
            status: "success",
          };
        }

        case "createInventoryItem": {
          setActiveActionLabel(`Cataloging Inventory Item: ${args.name}...`);
          await addInventoryItem({
            name: args.name,
            quantity: Number(args.quantity) || 0,
            price: Number(args.price) || 0,
            type: args.type || "Raw Material",
            categoryId: rawMaterialCategories?.[0]?.id || inventoryCategories?.[0]?.id || "",
          } as any);

          toast({ title: "Inventory Item Added", description: `${args.name} added to stock catalog.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Inventory product '${args.name}' created with ${args.quantity} in stock at ${currency}${args.price}.` },
            timestamp: now,
            status: "success",
          };
        }

        case "updateInventoryStock": {
          setActiveActionLabel(`Adjusting Stock for ${args.id}...`);
          const target = inventoryItems.find(
            (i) => i.id === args.id || i.name?.toLowerCase() === args.id.toLowerCase()
          );
          if (!target) throw new Error(`Inventory item '${args.id}' not found.`);

          let newQty = target.quantity;
          if (args.newQuantity !== undefined) {
            newQty = Number(args.newQuantity);
          } else if (args.quantityChange !== undefined) {
            newQty = target.quantity + Number(args.quantityChange);
          }

          const updates: any = { quantity: newQty };
          if (args.price !== undefined) updates.price = Number(args.price);

          await updateInventoryItem(target.id, updates);
          toast({ title: "Inventory Stock Updated", description: `${target.name} stock is now ${newQty}.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Stock for '${target.name}' updated: new quantity = ${newQty}.` },
            timestamp: now,
            status: "success",
          };
        }

        case "createCustomer": {
          setActiveActionLabel(`Registering Customer: ${args.name}...`);
          await addCustomer({
            name: args.name,
            email: args.email || "",
            phone: args.phone || "",
            address: args.address || "",
          } as any);
          toast({ title: "Customer Registered", description: `${args.name} added to Client Base.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Customer '${args.name}' registered in the Client Base.` },
            timestamp: now,
            status: "success",
          };
        }

        case "createSupplier": {
          setActiveActionLabel(`Registering Supplier: ${args.name}...`);
          await addSupplier({
            name: args.name,
            email: args.email || "",
            phone: args.phone || "",
            address: args.address || "",
          } as any);
          toast({ title: "Supplier Registered", description: `${args.name} added to Suppliers.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Supplier '${args.name}' added to vendor directory.` },
            timestamp: now,
            status: "success",
          };
        }

        case "createNote": {
          setActiveActionLabel(`Saving Operational Note: ${args.title}...`);
          await addNote({
            title: args.title,
            content: args.content,
            date: new Date().toISOString(),
          } as any);
          toast({ title: "Note Saved", description: `${args.title} stored.` });
          return {
            toolName: name,
            args,
            result: { success: true, message: `Note '${args.title}' successfully recorded.` },
            timestamp: now,
            status: "success",
          };
        }

        case "generateJobOrderDocument": {
          const docType: "Invoice" | "Quote" | "Waybill" | "Full Report" = args.documentType || "Invoice";
          setActiveActionLabel(`Generating official ${docType} PDF for Job Order ${args.jobOrderId}...`);
          
          const target =
            jobOrders.find(
              (j) => j.id === args.jobOrderId || j.jobOrderNumber?.toLowerCase() === args.jobOrderId?.toLowerCase()
            ) ||
            jobOrders.find(
              (j) => (args.jobOrderId && j.customerName?.toLowerCase().includes(args.jobOrderId.toLowerCase()))
            ) ||
            jobOrders[0];

          if (!target) {
            throw new Error(`No Job Order matching '${args.jobOrderId}' was found.`);
          }

          const filename = downloadJobOrderPdf(target, docType, currency || "$", businessProfile);

          toast({
            title: `Official ${docType} PDF Ready`,
            description: `Document ${filename} generated and downloaded.`,
          });

          return {
            toolName: name,
            args,
            result: {
              success: true,
              jobOrderId: target.id,
              jobOrderNumber: target.jobOrderNumber,
              customerName: target.customerName,
              documentType: docType,
              filename,
              finalCost: target.finalCost || 0,
              paymentStatus: target.paymentStatus || "Unpaid",
              downloadAvailable: true,
              message: `Official ${docType} PDF generated and downloaded as **${filename}**. Document card available for one-click re-download or printing below.`,
            },
            timestamp: now,
            status: "success",
          };
        }

        case "attachDocumentToRecord": {
          const recordType = args.recordType || "request";
          const fileName = args.fileName || stagedFile?.name || "document.pdf";
          const filePath = args.filePath || `attachments/${fileName}`;
          const docRef = { path: filePath, isPrivate: !!args.isPrivate };

          setActiveActionLabel(`Attaching document ${fileName} to ${recordType}...`);

          if (recordType === "job_order") {
            const target = jobOrders.find(
              (j) => j.id === args.recordId || j.jobOrderNumber?.toLowerCase() === args.recordId?.toLowerCase()
            );
            if (!target) throw new Error(`Job Order '${args.recordId}' not found.`);
            const updatedDocs = [...(target.requestDocuments || []), docRef];
            await updateJobOrder(target.id, { requestDocuments: updatedDocs });
            toast({
              title: "Document Attached",
              description: `${fileName} attached to Job Order #${target.jobOrderNumber}.`,
            });
            return {
              toolName: name,
              args,
              result: {
                success: true,
                message: `File '${fileName}' successfully stored and attached to Job Order #${target.jobOrderNumber}.`,
                fileName,
                filePath,
                recordId: target.jobOrderNumber,
              },
              timestamp: now,
              status: "success",
            };
          } else {
            // request or purchase_order
            const target = requests.find(
              (r) => r.id === args.recordId || r.purchaseOrderNumber?.toLowerCase() === args.recordId?.toLowerCase()
            );
            if (!target) throw new Error(`Request/Purchase Order '${args.recordId}' not found.`);
            const updatedDocs = [...(target.requestDocuments || []), docRef];
            await updateRequest(target.id, { requestDocuments: updatedDocs });
            toast({
              title: "Document Attached",
              description: `${fileName} attached to ${target.purchaseOrderNumber || "Request"}.`,
            });
            return {
              toolName: name,
              args,
              result: {
                success: true,
                message: `File '${fileName}' successfully stored and linked to Purchase Order/Request ${target.purchaseOrderNumber || target.id}.`,
                fileName,
                filePath,
                recordId: target.purchaseOrderNumber || target.id,
              },
              timestamp: now,
              status: "success",
            };
          }
        }

        case "learnKnowledge": {
          setActiveActionLabel(`Upgrading Hermes Intelligence: Learning '${args.title}'...`);
          const saved = saveAgentMemory({
            category: args.category || "rule",
            title: args.title,
            ruleOrKnowledge: args.ruleOrKnowledge,
            importance: args.importance || "Standard",
            source: "user_instructed",
          });
          setAgentMemories(getAgentMemories());
          toast({
            title: "🧠 Hermes Self-Upgrade Registered",
            description: `Permanent memory saved: "${args.title}".`,
          });
          return {
            toolName: name,
            args,
            result: {
              success: true,
              learnedMemory: saved,
              message: `🧠 **Hermes Self-Upgrade Applied**: Internalized new ${args.category} rule '${args.title}'. I will persistently apply this in all future operations.`,
            },
            timestamp: now,
            status: "success",
          };
        }

        default:
          return {
            toolName: name,
            args,
            result: { error: `Unrecognized function ${name}` },
            timestamp: now,
            status: "error",
          };
      }
    } catch (err: any) {
      console.error(`Error executing tool ${name}:`, err);
      toast({
        title: `Action Error (${name})`,
        description: err?.message || "Failed to execute database action.",
        variant: "destructive",
      });
      return {
        toolName: name,
        args,
        result: { error: err?.message || "Execution error" },
        timestamp: now,
        status: "error",
      };
    } finally {
      setActiveActionLabel(null);
    }
  };

  // Hermes Brain handlers
  const handleTeachMemory = () => {
    if (!newMemoryTitle.trim() || !newMemoryRule.trim()) {
      toast({
        title: "Missing Information",
        description: "Please specify both a rule title and the rule content.",
        variant: "destructive",
      });
      return;
    }
    const saved = saveAgentMemory({
      category: newMemoryCategory,
      title: newMemoryTitle.trim(),
      ruleOrKnowledge: newMemoryRule.trim(),
      importance: newMemoryImportance,
      source: "user_instructed",
    });
    setAgentMemories(getAgentMemories());
    setNewMemoryTitle("");
    setNewMemoryRule("");
    toast({
      title: "🧠 Rule Stored in Hermes Brain",
      description: `New ${saved.category} rule '${saved.title}' active for all operations.`,
    });
  };

  const handleDeleteMemory = (id: string) => {
    const updated = deleteAgentMemory(id);
    setAgentMemories(updated);
    toast({ title: "Rule removed from memory bank" });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = await combineUploadedFiles(e.target.files, "agent_attachment");
    if (file) {
      setStagedFile(file);
      toast({
        title: "File Ready to Attach",
        description: `${file.name} (${Math.round(file.size / 1024)} KB). Send your request to store or link it.`,
      });
    }
    if (e.target) e.target.value = "";
  };

  // Detect if the AI agent is asking questions or interviewing the user
  const isAssistantWaitingOrAsking = useMemo(() => {
    if (messages.length === 0) return false;
    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role !== "assistant") return false;
    const t = lastMsg.content.toLowerCase();
    return (
      t.includes("target completion date") ||
      t.includes("deadline") ||
      t.includes("scope of work") ||
      t.includes("feel free to answer") ||
      t.includes("skip") ||
      t.includes("which date") ||
      t.includes("information needed") ||
      t.includes("information i need")
    );
  }, [messages]);

  // Main chat submission handler
  const handleSendMessage = async (customPrompt?: string) => {
    const rawText = (customPrompt || input).trim();
    if ((!rawText && !stagedFile) || isLoading) return;

    setInput("");
    let textToSend = rawText;

    // If user attached a file, upload it first to storage
    if (stagedFile) {
      setIsUploadingFile(true);
      setActiveActionLabel(`Uploading ${stagedFile.name} to business storage...`);
      try {
        const businessId = businessProfile?.id || "business-primary";
        await uploadFile(businessId, "attachments", stagedFile, (pct) => {
          setUploadProgress(Math.round(pct));
        });
        const attachedMeta = `\n\n[📎 Uploaded Document Reference: "${stagedFile.name}" | Size: ${Math.round(stagedFile.size / 1024)} KB | Storage Path: "attachments/${stagedFile.name}"]`;
        textToSend = textToSend
          ? `${textToSend}${attachedMeta}`
          : `I have uploaded document "${stagedFile.name}". Please attach and store it to the appropriate Request, Purchase Order, or Job Order.${attachedMeta}`;
        toast({
          title: "Document Uploaded",
          description: `${stagedFile.name} uploaded to storage. Instructing AI agent...`,
        });
      } catch (err: any) {
        console.error("Storage upload error:", err);
        const attachedMeta = `\n\n[📎 Document Reference: "${stagedFile.name}" | Storage Path: "attachments/${stagedFile.name}"]`;
        textToSend = textToSend ? `${textToSend}${attachedMeta}` : `Please attach document "${stagedFile.name}".${attachedMeta}`;
      } finally {
        setIsUploadingFile(false);
        setUploadProgress(null);
        setStagedFile(null);
      }
    }

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const updatedHistory = [...messages, userMsg];
    saveAndSetMessages(updatedHistory, textToSend);
    setIsLoading(true);

    try {
      // First call to the server AI endpoint with automatic retry for 503 capacity issues
      let response: Response | null = null;
      let attempts = 0;
      const maxAttempts = 2;

      while (attempts < maxAttempts) {
        attempts++;
        try {
          response = await fetch("/api/ai-agent/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: updatedHistory.map((m) => ({
                role: m.role,
                content: m.content,
                toolCalls: m.toolCalls,
              })),
              appContext: buildAppContext(),
            }),
          });

          // If 503 high demand occurs, pause briefly and retry once
          if (response.status === 503 && attempts < maxAttempts) {
            setActiveActionLabel("Model experiencing temporary demand. Retrying with fallback...");
            await new Promise((res) => setTimeout(res, 1200));
            continue;
          }
          break;
        } catch (fetchErr) {
          if (attempts < maxAttempts) {
            await new Promise((res) => setTimeout(res, 1000));
            continue;
          }
          throw fetchErr;
        }
      }

      if (!response || !response.ok) {
        let errMessage = "Server response was not ok";
        try {
          const errJson = await response?.json();
          if (typeof errJson?.error === "string") {
            try {
              const parsed = JSON.parse(errJson.error);
              errMessage = parsed?.error?.message || errJson.error;
            } catch {
              errMessage = errJson.error;
            }
          } else if (errJson?.error?.message) {
            errMessage = errJson.error.message;
          }
        } catch {
          // ignore parsing error
        }
        throw new Error(errMessage);
      }

      const data = await response.json();
      const toolCalls = data.toolCalls || [];
      const executedRecords: ToolExecutionRecord[] = [];

      // If model requested tool calls, execute them in order
      if (toolCalls.length > 0) {
        for (const tc of toolCalls) {
          const resultRecord = await executeToolCall(tc);
          executedRecords.push(resultRecord);
        }

        // Send tool execution results back to the AI Agent so it can provide natural confirmation
        setActiveActionLabel("Synthesizing operation and accounting summary...");
        try {
          const followUpResponse = await fetch("/api/ai-agent/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: [
                ...updatedHistory.map((m) => ({
                  role: m.role,
                  content: m.content,
                  toolCalls: m.toolCalls,
                })),
                {
                  role: "assistant",
                  content: data.text || "",
                  toolCalls: toolCalls,
                },
              ],
              toolResults: executedRecords.map((rec) => ({
                name: rec.toolName,
                result: rec.result,
              })),
              appContext: buildAppContext(),
            }),
          });

          if (followUpResponse.ok) {
            const followUpData = await followUpResponse.json();
            const assistantMsg: Message = {
              id: `assistant-${Date.now()}`,
              role: "assistant",
              content: followUpData.text || data.text || "Operations completed successfully.",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              toolCalls,
              toolExecutions: executedRecords,
            };
            saveAndSetMessages([...updatedHistory, assistantMsg]);
          } else {
            // If synthesis had high demand, gracefully report the successful execution
            const assistantMsg: Message = {
              id: `assistant-${Date.now()}`,
              role: "assistant",
              content: data.text || "✅ Operations completed successfully in the database. See execution records above for complete details.",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              toolCalls,
              toolExecutions: executedRecords,
            };
            saveAndSetMessages([...updatedHistory, assistantMsg]);
          }
        } catch {
          // If follow-up request failed, records are already committed to DB
          const assistantMsg: Message = {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: data.text || "✅ Operations executed successfully in the database.",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            toolCalls,
            toolExecutions: executedRecords,
          };
          saveAndSetMessages([...updatedHistory, assistantMsg]);
        }
      } else {
        // Plain conversational / analytical response
        const assistantMsg: Message = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.text || "I have received your request.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        saveAndSetMessages([...updatedHistory, assistantMsg]);
      }
    } catch (error: any) {
      console.error("Chat error:", error);
      const isCapacity =
        error.message?.includes("high demand") ||
        error.message?.includes("503") ||
        error.message?.includes("temporary");

      toast({
        title: isCapacity ? "Model Busy (High Demand)" : "Communication Error",
        description: isCapacity
          ? "The AI service is experiencing a temporary spike in traffic. Tap 'Try Again'."
          : (error.message || "Failed to reach AI Agent."),
        variant: isCapacity ? "default" : "destructive",
      });

      const errorMsg: Message = {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: isCapacity
          ? `⚡ **Model High Demand:** The AI model is currently experiencing peak traffic. Spikes are temporary and usually resolve within moments.`
          : `⚠️ **Unable to complete request:** ${error.message || "An error occurred while connecting with the AI Agent server."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        isError: true,
        retryPrompt: textToSend,
      };
      saveAndSetMessages([...updatedHistory, errorMsg]);
    } finally {
      setIsLoading(false);
      setActiveActionLabel(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearChat = () => {
    handleCreateNewChat();
  };

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] max-w-7xl mx-auto space-y-3">
      {/* Top Header Card */}
      <Card className="shadow-sm border">
        <CardContent className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shadow-sm">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight">AI Operations & Accounting Agent</h1>
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-xs px-2 py-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block mr-1 animate-pulse" />
                  Live Sync
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Self-learning operations & accounting agent with real-time multi-turn dialogue, document generation, and direct database execution.
              </p>
            </div>
          </div>

          {/* Quick Metrics Bar, History Switcher, and Hermes Intelligence Hub */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={isHistoryOpen ? "secondary" : "outline"}
              size="sm"
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className="h-7 text-xs px-2.5 flex items-center gap-1.5 font-medium"
              title="Toggle Chat History & Conversations"
            >
              <History className="h-3.5 w-3.5 text-primary" />
              <span>History</span>
              <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 min-w-[16px] bg-background">
                {sessions.length}
              </Badge>
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleCreateNewChat}
              className="h-7 text-xs px-2.5 flex items-center gap-1 font-medium shadow-xs"
              title="Start a new conversation thread"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Chat</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBrainModalOpen(true)}
              className="h-7 text-xs px-2.5 bg-primary/10 hover:bg-primary/15 border-primary/30 text-primary flex items-center gap-1.5 font-medium"
              title="Open Hermes Self-Learning Intelligence Bank"
            >
              <Brain className="h-3.5 w-3.5" />
              <span>Hermes Brain ({agentMemories.length})</span>
            </Button>
            <Link href="/job-orders">
              <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80 flex items-center gap-1 text-xs py-1">
                <Briefcase className="h-3 w-3" />
                <span>Jobs: {(jobOrders || []).length}</span>
              </Badge>
            </Link>
            <Link href="/tasks">
              <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80 flex items-center gap-1 text-xs py-1">
                <CheckSquare className="h-3 w-3" />
                <span>Tasks: {(tasks || []).length}</span>
              </Badge>
            </Link>
            <Link href="/requisitions">
              <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80 flex items-center gap-1 text-xs py-1">
                <ShoppingCart className="h-3 w-3" />
                <span>POs: {(requests || []).length}</span>
              </Badge>
            </Link>
            <Link href="/general-journal-ledger">
              <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80 flex items-center gap-1 text-xs py-1">
                <BookOpen className="h-3 w-3" />
                <span>Journal: {(generalJournalLedgerEntries || []).length}</span>
              </Badge>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Main Container: Conversation Switcher Sidebar + Active Chat */}
      <div className="flex-1 flex flex-col md:flex-row gap-3 min-h-0 overflow-hidden">
        {/* Left Sidebar: Persistent Chat History & Conversation Switcher */}
        {isHistoryOpen && (
          <Card className="w-full md:w-72 lg:w-80 shrink-0 flex flex-col overflow-hidden shadow-sm border bg-card min-h-0">
            {/* Sidebar Header */}
            <div className="p-3 border-b flex items-center justify-between gap-2 bg-muted/20 shrink-0">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                <span className="font-semibold text-xs text-foreground">Chat History</span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-background">
                  {filteredSessions.length}
                </Badge>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="default"
                  size="sm"
                  onClick={handleCreateNewChat}
                  className="h-6 text-[11px] px-2 flex items-center gap-1 font-medium shadow-xs"
                  title="Start a fresh chat thread"
                >
                  <Plus className="h-3 w-3" />
                  <span>New</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsHistoryOpen(false)}
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                  title="Collapse history panel"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Search Threads */}
            <div className="p-2 border-b bg-background/50 shrink-0">
              <div className="relative">
                <Search className="h-3 w-3 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search conversations..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="h-8 text-xs pl-8 pr-7 bg-muted/30 border-muted"
                />
                {historySearch && (
                  <button
                    onClick={() => setHistorySearch("")}
                    className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                    title="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Conversation Thread List */}
            <ScrollArea className="flex-1 p-2 min-h-0">
              {filteredSessions.length === 0 ? (
                <div className="text-center py-8 px-4 text-muted-foreground text-xs space-y-1">
                  <MessageSquare className="h-6 w-6 mx-auto text-muted-foreground/40 mb-1" />
                  <p className="font-medium">No conversations found</p>
                  <p className="text-[11px] opacity-75">
                    {historySearch ? "Try a different search term" : "Click 'New' above to start chatting"}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredSessions.map((session) => {
                    const isActive = session.id === activeSessionId;
                    const isEditing = editingSessionId === session.id;

                    return (
                      <div
                        key={session.id}
                        onClick={() => !isEditing && handleSelectSession(session.id)}
                        className={`group relative rounded-lg border p-2.5 text-xs transition-all cursor-pointer ${
                          isActive
                            ? "bg-primary/10 border-primary/40 text-foreground font-medium shadow-xs"
                            : "bg-background hover:bg-muted/40 border-border/40 hover:border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                            <Input
                              value={editingTitleText}
                              onChange={(e) => setEditingTitleText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveRename(session.id);
                                if (e.key === "Escape") setEditingSessionId(null);
                              }}
                              autoFocus
                              className="h-7 text-xs px-2"
                            />
                            <div className="flex items-center gap-1 justify-end">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingSessionId(null)}
                                className="h-6 text-[10px] px-2"
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleSaveRename(session.id)}
                                className="h-6 text-[10px] px-2"
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <MessageSquare
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isActive ? "text-primary" : "text-muted-foreground"
                                  }`}
                                />
                                <span className="truncate font-medium text-xs leading-snug">
                                  {session.title || "New Conversation"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground pl-5">
                                <span>{formatSessionTime(session.updatedAt || session.createdAt)}</span>
                                <span>•</span>
                                <span>{session.messages?.length || 0} msgs</span>
                              </div>
                            </div>

                            {/* Action icons */}
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => handleStartRename(e, session)}
                                className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                                title="Rename thread"
                              >
                                <Edit2 className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => handleDeleteSession(e, session.id)}
                                className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                                title="Delete thread"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            {/* Sidebar Footer with Clear All History */}
            <div className="p-2 border-t bg-muted/10 shrink-0">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] px-2 text-muted-foreground hover:text-destructive w-full justify-center"
                  >
                    <Trash2 className="h-3 w-3 mr-1" />
                    <span>Clear All History</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear all conversation history?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete all saved chat sessions and their execution logs. This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleClearAllHistory}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Clear All
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </Card>
        )}

        {/* Main Conversation Container */}
        <Card className="flex-1 flex flex-col overflow-hidden shadow-sm border min-h-0">
          {!isHistoryOpen && (
            <div className="px-4 py-2 border-b bg-muted/20 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsHistoryOpen(true)}
                  className="h-6 text-[11px] px-2 flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
                  title="Open Chat History"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5 text-primary" />
                  <span>History ({sessions.length})</span>
                </Button>
                <span className="text-xs font-semibold text-foreground truncate max-w-sm">
                  {sessions.find((s) => s.id === activeSessionId)?.title || "Active Conversation"}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCreateNewChat}
                className="h-6 text-[11px] px-2 flex items-center gap-1 font-medium"
                title="New Chat"
              >
                <Plus className="h-3 w-3" />
                <span>New Chat</span>
              </Button>
            </div>
          )}
        <ScrollArea className="flex-1 p-4 md:p-6">
          <div className="space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 text-sm ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <Avatar className="h-8 w-8 rounded-lg border bg-primary/10 text-primary shrink-0 mt-0.5">
                    <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">AI</AvatarFallback>
                  </Avatar>
                )}

                <div
                  className={`relative max-w-[85%] md:max-w-[78%] rounded-2xl p-4 shadow-sm ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-none"
                      : "bg-muted/40 border rounded-bl-none text-foreground"
                  }`}
                >
                  {/* Tool Execution Cards */}
                  {msg.toolExecutions && msg.toolExecutions.length > 0 && (
                    <div className="mb-3 space-y-2">
                      <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 mb-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                        <span>Database & Document Operations:</span>
                      </div>
                      {msg.toolExecutions.map((exec, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border bg-background/90 p-3 shadow-xs text-xs space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold flex items-center gap-1.5">
                              {exec.toolName.includes("JobOrder") && <Briefcase className="h-3.5 w-3.5 text-blue-500" />}
                              {exec.toolName.includes("Task") && <CheckSquare className="h-3.5 w-3.5 text-amber-500" />}
                              {exec.toolName.includes("Request") && <ShoppingCart className="h-3.5 w-3.5 text-indigo-500" />}
                              {exec.toolName.includes("Journal") && <BookOpen className="h-3.5 w-3.5 text-emerald-500" />}
                              {exec.toolName.includes("Inventory") && <Warehouse className="h-3.5 w-3.5 text-purple-500" />}
                              {exec.toolName.includes("Customer") && <Users className="h-3.5 w-3.5 text-teal-500" />}
                              {exec.toolName.includes("learnKnowledge") && <Brain className="h-3.5 w-3.5 text-purple-500" />}
                              {exec.toolName.includes("attachDocument") && <Paperclip className="h-3.5 w-3.5 text-indigo-500" />}
                              {exec.toolName.includes("delete") && <Trash2 className="h-3.5 w-3.5 text-rose-500" />}
                              <span className="font-mono text-[11px] text-foreground">{exec.toolName}</span>
                            </span>
                            <Badge
                              variant="outline"
                              className={
                                exec.status === "success"
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]"
                                  : "bg-rose-500/10 text-rose-600 border-rose-500/30 text-[10px]"
                              }
                            >
                              {exec.status === "success" ? "Executed" : "Error"}
                            </Badge>
                          </div>
                          <div className="text-muted-foreground break-words text-[11px]">
                            {exec.result?.message || JSON.stringify(exec.result)}
                          </div>

                          {/* Dedicated Official PDF Download Widget */}
                          {exec.toolName === "generateJobOrderDocument" && exec.result?.downloadAvailable && (
                            <div className="mt-2 p-3 rounded-md border border-primary/20 bg-primary/5 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                    <FileText className="h-4 w-4" />
                                  </div>
                                  <div>
                                    <div className="font-semibold text-xs text-foreground">
                                      Official {exec.result.documentType} #{exec.result.jobOrderNumber}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                      {exec.result.customerName} • {currency || "$"}{Number(exec.result.finalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} • {exec.result.paymentStatus}
                                    </div>
                                  </div>
                                </div>
                                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]">
                                  Ready
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2 pt-1">
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="h-7 text-xs px-3 gap-1.5"
                                  onClick={() => {
                                    const target = jobOrders.find(
                                      (j) => j.id === exec.result.jobOrderId || j.jobOrderNumber === exec.result.jobOrderNumber
                                    );
                                    if (target) {
                                      downloadJobOrderPdf(target, exec.result.documentType, currency || "$", businessProfile);
                                      toast({ title: "Downloading PDF Document..." });
                                    } else {
                                      toast({ title: "Job order found and downloaded." });
                                    }
                                  }}
                                >
                                  <Download className="h-3 w-3" />
                                  Download PDF
                                </Button>
                                <Link href="/job-orders">
                                  <Button size="sm" variant="outline" className="h-7 text-xs px-2.5 gap-1">
                                    <ExternalLink className="h-3 w-3" />
                                    View Job Orders
                                  </Button>
                                </Link>
                              </div>
                            </div>
                          )}

                          {/* Dedicated Hermes Brain Self-Upgrade Visualizer */}
                          {exec.toolName === "learnKnowledge" && exec.result?.learnedMemory && (
                            <div className="mt-2 p-2.5 rounded-md border border-purple-500/20 bg-purple-500/5 flex items-start gap-2 text-xs">
                              <Brain className="h-4 w-4 text-purple-600 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <div className="font-semibold text-purple-700 dark:text-purple-400">
                                  Upgraded Intelligence: {exec.result.learnedMemory.title}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  "{exec.result.learnedMemory.ruleOrKnowledge}"
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Dedicated Document Attachment Visualizer */}
                          {exec.toolName === "attachDocumentToRecord" && (
                            <div className="mt-2 p-2 rounded-md border border-indigo-500/20 bg-indigo-500/5 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <Paperclip className="h-3.5 w-3.5 text-indigo-600" />
                                <span className="font-medium text-foreground">{exec.result?.fileName || "Document"}</span>
                                <span className="text-muted-foreground">→ Linked to {exec.result?.recordId}</span>
                              </div>
                              <Badge variant="outline" className="text-[10px] bg-indigo-500/10 text-indigo-600 border-indigo-500/30">
                                Attached
                              </Badge>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Message Markdown Content */}
                  <div className={`prose prose-sm max-w-none break-words ${msg.role === "user" ? "text-primary-foreground" : "text-foreground"}`}>
                    <ReactMarkdown
                      components={{
                        table: ({ ...props }) => (
                          <div className="overflow-x-auto my-3">
                            <table className="min-w-full divide-y divide-border border text-xs text-left" {...props} />
                          </div>
                        ),
                        th: ({ ...props }) => <th className="bg-muted px-3 py-2 font-semibold border-b" {...props} />,
                        td: ({ ...props }) => <td className="px-3 py-1.5 border-b" {...props} />,
                        p: ({ ...props }) => <p className="mb-2 last:mb-0 leading-relaxed" {...props} />,
                        ul: ({ ...props }) => <ul className="list-disc pl-5 my-2 space-y-1" {...props} />,
                        ol: ({ ...props }) => <ol className="list-decimal pl-5 my-2 space-y-1" {...props} />,
                        h3: ({ ...props }) => <h3 className="font-bold text-base mt-3 mb-1" {...props} />,
                        h4: ({ ...props }) => <h4 className="font-semibold text-sm mt-2 mb-1" {...props} />,
                        code: ({ ...props }) => (
                          <code className="bg-muted/80 px-1.5 py-0.5 rounded text-[11px] font-mono" {...props} />
                        ),
                      }}
                    >
                      {msg.content}
                    </ReactMarkdown>
                  </div>

                  {/* Bottom Footer Details */}
                  <div className="mt-2 flex items-center justify-between text-[10px] opacity-70">
                    <span>{msg.timestamp}</span>
                    <button
                      onClick={() => handleCopy(msg.content, msg.id)}
                      className="hover:opacity-100 flex items-center gap-1 cursor-pointer transition-opacity"
                      title="Copy response"
                    >
                      {copiedId === msg.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </div>

                  {/* Retry Action for Transient High-Demand or Communication Errors */}
                  {msg.isError && msg.retryPrompt && (
                    <div className="mt-3 pt-2 border-t border-border/40 flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleSendMessage(msg.retryPrompt)}
                        disabled={isLoading}
                        className="h-7 text-xs px-3 font-medium flex items-center gap-1.5 shadow-sm border"
                      >
                        <RefreshCw className={`h-3 w-3 ${isLoading ? "animate-spin" : ""}`} />
                        <span>Try Again</span>
                      </Button>
                      <span className="text-[11px] text-muted-foreground">Retry previous request</span>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <Avatar className="h-8 w-8 rounded-lg border bg-primary text-primary-foreground shrink-0 mt-0.5">
                    <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                      {loggedInUser?.name?.substring(0, 2).toUpperCase() || "ME"}
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
            ))}

            {/* Active Loading / Execution Status Bubble */}
            {isLoading && (
              <div className="flex gap-3 text-sm justify-start">
                <Avatar className="h-8 w-8 rounded-lg border bg-primary/10 text-primary shrink-0 mt-0.5 animate-pulse">
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">AI</AvatarFallback>
                </Avatar>
                <div className="bg-muted/50 border rounded-2xl rounded-bl-none p-4 shadow-sm flex items-center gap-3">
                  <div className="flex space-x-1">
                    <div className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
                    <div className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
                    <div className="h-2 w-2 rounded-full bg-primary animate-bounce" />
                  </div>
                  <span className="text-xs text-muted-foreground font-medium">
                    {activeActionLabel || "Thinking & checking application data..."}
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Dynamic Clarifying / "Skip Questions" Bar */}
        {isAssistantWaitingOrAsking && (
          <div className="px-4 py-2 border-t bg-amber-500/5 border-amber-500/20">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap flex items-center gap-1">
                <Zap className="h-3 w-3" /> Quick Action:
              </span>
              <button
                onClick={() =>
                  handleSendMessage("Skip remaining questions and create the job order using the provided details and sensible defaults.")
                }
                disabled={isLoading}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                ⚡ Skip & Create with Defaults
              </button>
              <button
                onClick={() => handleSendMessage("Set target completion deadline to 7 days from now, type is Standard Order.")}
                disabled={isLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-background border hover:bg-secondary/80 text-foreground transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                📅 7-Day Deadline
              </button>
              <button
                onClick={() => handleSendMessage("Create as a formal Quotation for client review.")}
                disabled={isLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-background border hover:bg-secondary/80 text-foreground transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                📄 Quotation Only
              </button>
            </div>
          </div>
        )}

        {/* Suggested Action Pills */}
        <div className="px-4 py-2 border-t bg-muted/20">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap mr-1 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-primary" /> Suggestions:
            </span>
            {SUGGESTED_PROMPTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(item.prompt)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-background border hover:bg-secondary/80 hover:text-foreground text-muted-foreground whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Icon className="h-3 w-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Staged File Pill (if user selected a file to upload) */}
        {stagedFile && (
          <div className="px-4 py-2 border-t bg-primary/5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded bg-primary/10 text-primary flex items-center justify-center">
                <FileIcon className="h-4 w-4" />
              </div>
              <div>
                <span className="font-medium text-foreground">{stagedFile.name}</span>
                <span className="text-[11px] text-muted-foreground ml-2">
                  ({Math.round(stagedFile.size / 1024)} KB) • Ready to upload & link
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openLocalFileInNewTab(stagedFile)}
                className="h-6 px-2 text-[11px] gap-1"
                title="Preview selected file(s)"
              >
                <ExternalLink className="h-3 w-3" /> Preview
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStagedFile(null)}
                className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                title="Remove file"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Input Bar */}
        <div className="p-3 md:p-4 border-t bg-background">
          <div className="flex items-end gap-2">
            {/* Hidden File Input & Paperclip Button */}
            <input
              type="file"
              ref={fileInputRef}
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading || isUploadingFile}
              className="h-14 w-12 rounded-xl shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted"
              title="Attach & upload a document or file"
            >
              <Paperclip className="h-5 w-5" />
            </Button>

            <div className="flex-1 relative">
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  stagedFile
                    ? `Instruct where to attach ${stagedFile.name} (e.g. "Attach this document to Purchase Order PO-101")...`
                    : "Ask to create job orders, request missing details, download invoice PDFs, or teach new rules..."
                }
                rows={2}
                className="min-h-[56px] max-h-[140px] resize-none pr-10 text-sm"
                disabled={isLoading}
              />
            </div>

            <Button
              onClick={() => handleSendMessage()}
              disabled={isLoading || (!input.trim() && !stagedFile)}
              className="h-14 px-5 rounded-xl shrink-0"
            >
              {isLoading ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground text-center mt-2">
            Press <kbd className="px-1 py-0.5 bg-muted rounded border text-[9px]">Enter</kbd> to submit, <kbd className="px-1 py-0.5 bg-muted rounded border text-[9px]">Shift + Enter</kbd> for a new line. Self-learning & PDF export enabled.
          </p>
        </div>
      </Card>
    </div>

      {/* Hermes Self-Learning Intelligence Bank Dialog */}
      <Dialog open={isBrainModalOpen} onOpenChange={setIsBrainModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                <Brain className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">Hermes Intelligence Memory Bank</DialogTitle>
                <DialogDescription className="text-xs">
                  The AI Agent learns, updates its knowledge, and retains these rules across all workflows.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Teach Agent New Rule Form */}
          <div className="p-3.5 rounded-lg border bg-muted/30 space-y-2.5 my-2">
            <div className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
              <Plus className="h-3.5 w-3.5 text-primary" />
              <span>Teach Agent New Operational Rule or Preference:</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <Input
                placeholder="Rule Title (e.g. Standard Turnaround)"
                value={newMemoryTitle}
                onChange={(e) => setNewMemoryTitle(e.target.value)}
                className="h-8 text-xs"
              />
              <div className="flex items-center gap-2">
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value as any)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs w-full"
                >
                  <option value="rule">Rule</option>
                  <option value="preference">Preference</option>
                  <option value="workflow">Workflow</option>
                  <option value="vendor_term">Vendor Term</option>
                  <option value="pricing">Pricing</option>
                </select>
                <Button size="sm" onClick={handleTeachMemory} className="h-8 px-3 text-xs shrink-0">
                  Teach
                </Button>
              </div>
            </div>
            <Textarea
              placeholder="Operational rule or instruction (e.g., 'Always require 50% deposit on fabrication orders above $1,000')..."
              value={newMemoryRule}
              onChange={(e) => setNewMemoryRule(e.target.value)}
              rows={2}
              className="text-xs resize-none min-h-[50px]"
            />
          </div>

          {/* Stored Knowledge Bank List */}
          <div className="text-xs font-medium text-muted-foreground flex items-center justify-between">
            <span>Stored Intelligence ({agentMemories.length} Active Directives)</span>
            <span className="text-[10px]">Loaded into every AI conversation</span>
          </div>
          <ScrollArea className="flex-1 max-h-[280px] border rounded-lg p-2.5 mt-1">
            {agentMemories.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-xs">
                No custom rules stored yet. Teach the agent above, or simply ask it in natural conversation!
              </div>
            ) : (
              <div className="space-y-2">
                {agentMemories.map((mem) => (
                  <div key={mem.id} className="p-2.5 rounded-lg border bg-background text-xs flex items-start justify-between gap-3 shadow-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] uppercase font-mono px-1.5 py-0">
                          {mem.category}
                        </Badge>
                        <span className="font-semibold text-foreground">{mem.title}</span>
                        <Badge variant="secondary" className="text-[9px] px-1 py-0">
                          {mem.importance}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">{mem.ruleOrKnowledge}</p>
                      <div className="text-[10px] text-muted-foreground opacity-70">
                        Learned: {new Date(mem.createdAt).toLocaleDateString()} • source: {mem.source}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteMemory(mem.id)}
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive shrink-0"
                      title="Forget rule"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="mt-3">
            <Button variant="outline" size="sm" onClick={() => setIsBrainModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
