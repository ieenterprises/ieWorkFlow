import bufferMod from "node:buffer";
if (bufferMod && !(bufferMod as any).SlowBuffer) {
  (bufferMod as any).SlowBuffer = bufferMod.Buffer;
}

import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const createJobOrderDeclaration: FunctionDeclaration = {
  name: "createJobOrder",
  description: "Create a new Job Order in the system for a customer with items, specifications, and deadline.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      customerName: { type: Type.STRING, description: "Name of the customer or client company" },
      type: { 
        type: Type.STRING, 
        description: "Type of job order: 'Order', 'Quote', or 'Rental'", 
        enum: ["Order", "Quote", "Rental"] 
      },
      deadline: { type: Type.STRING, description: "Target completion date in YYYY-MM-DD format" },
      generalRemark: { type: Type.STRING, description: "Overall job description, notes, or instructions" },
      items: {
        type: Type.ARRAY,
        description: "List of job order line items",
        items: {
          type: Type.OBJECT,
          properties: {
            description: { type: Type.STRING, description: "Item or service description" },
            quantity: { type: Type.NUMBER, description: "Quantity of the item" },
            price: { type: Type.NUMBER, description: "Unit price/cost of the item" },
            remark: { type: Type.STRING, description: "Item notes or specifications" }
          },
          required: ["description", "quantity"]
        }
      },
      status: {
        type: Type.STRING,
        description: "Initial job order status",
        enum: ["Not Started", "In Progress", "Completed", "Billed", "Rented Out"]
      }
    },
    required: ["customerName", "items"]
  }
};

const updateJobOrderDeclaration: FunctionDeclaration = {
  name: "updateJobOrder",
  description: "Update an existing Job Order's status, notes, or payment details.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "The Job Order ID or Job Order Number (e.g., JO-2026-001)" },
      status: {
        type: Type.STRING,
        description: "Updated status",
        enum: ["Not Started", "In Progress", "Completed", "Billed", "Rented Out"]
      },
      paymentStatus: {
        type: Type.STRING,
        description: "Payment status",
        enum: ["Unpaid", "Partially Paid", "Fully Paid"]
      },
      generalRemark: { type: Type.STRING, description: "Updated remarks or progress notes" }
    },
    required: ["id"]
  }
};

const deleteJobOrderDeclaration: FunctionDeclaration = {
  name: "deleteJobOrder",
  description: "Delete or cancel a Job Order from the system.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "The Job Order ID or Job Order Number to delete" },
      reason: { type: Type.STRING, description: "Reason for deleting or cancelling the job order" }
    },
    required: ["id"]
  }
};

const createTaskDeclaration: FunctionDeclaration = {
  name: "createTask",
  description: "Create and assign a new task to team members, optionally linked to a Job Order.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      description: { type: Type.STRING, description: "Description and deliverables of the task" },
      jobOrderId: { type: Type.STRING, description: "Optional Job Order ID this task is linked to" },
      dueDate: { type: Type.STRING, description: "Due date in YYYY-MM-DD format or ISO date" },
      assignedToUserNames: {
        type: Type.ARRAY,
        description: "Names of team members to assign the task to",
        items: { type: Type.STRING }
      },
      status: {
        type: Type.STRING,
        description: "Initial task status",
        enum: ["Pending", "In Progress", "Completed"]
      }
    },
    required: ["description"]
  }
};

const updateTaskDeclaration: FunctionDeclaration = {
  name: "updateTask",
  description: "Update an existing task status, due date, or description.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "Task ID or exact task description match" },
      status: {
        type: Type.STRING,
        description: "Updated status",
        enum: ["Pending", "In Progress", "Completed"]
      },
      description: { type: Type.STRING, description: "Updated description" },
      dueDate: { type: Type.STRING, description: "Updated due date (YYYY-MM-DD)" }
    },
    required: ["id"]
  }
};

const deleteTaskDeclaration: FunctionDeclaration = {
  name: "deleteTask",
  description: "Delete a task from the system.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "Task ID or description to delete" },
      reason: { type: Type.STRING, description: "Reason for deletion" }
    },
    required: ["id"]
  }
};

const createRequestOrPurchaseOrderDeclaration: FunctionDeclaration = {
  name: "createRequestOrPurchaseOrder",
  description: "Create a Purchase Order, Procurement Request, or Requisition with supplier, items, and cost.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      vendorName: { type: Type.STRING, description: "Supplier or vendor name" },
      description: { type: Type.STRING, description: "Description or purpose of the purchase request" },
      type: {
        type: Type.STRING,
        description: "Request type: 'purchase_order', 'request', or 'requisition'",
        enum: ["purchase_order", "request", "requisition"]
      },
      expenditureType: {
        type: Type.STRING,
        description: "Accounting categorization: 'Expense' (Operating Expense / OPEX) or 'CAPEX' (Capital Expenditure / Fixed Asset)",
        enum: ["Expense", "CAPEX"]
      },
      expenseCategoryName: { type: Type.STRING, description: "Name of the expense category (e.g., Office Supplies, Raw Materials, Maintenance)" },
      items: {
        type: Type.ARRAY,
        description: "List of items requested",
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: "Item or service name" },
            quantity: { type: Type.NUMBER, description: "Quantity ordered" },
            price: { type: Type.NUMBER, description: "Unit price" }
          },
          required: ["name", "quantity", "price"]
        }
      },
      status: {
        type: Type.STRING,
        description: "Status of the purchase order/request",
        enum: ["Pending", "For Review", "Approved", "Completed"]
      }
    },
    required: ["vendorName", "description", "items"]
  }
};

const updateRequestDeclaration: FunctionDeclaration = {
  name: "updateRequest",
  description: "Update the status or payment of a Request, Purchase Order, or Requisition.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "ID or Purchase Order Number of the request" },
      status: {
        type: Type.STRING,
        description: "Updated status",
        enum: ["Pending", "For Review", "Approved", "Rejected", "Completed"]
      },
      paymentStatus: {
        type: Type.STRING,
        description: "Updated payment status",
        enum: ["Unpaid", "Partially Paid", "Fully Paid"]
      }
    },
    required: ["id"]
  }
};

const deleteRequestDeclaration: FunctionDeclaration = {
  name: "deleteRequest",
  description: "Delete or cancel a Request, Purchase Order, or Requisition.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "Request ID or Purchase Order Number to delete" },
      reason: { type: Type.STRING, description: "Reason for deleting or cancelling" }
    },
    required: ["id"]
  }
};

const createGeneralJournalEntryDeclaration: FunctionDeclaration = {
  name: "createGeneralJournalEntry",
  description: "Record a double-entry bookkeeping entry into the General Journal Ledger.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      description: { type: Type.STRING, description: "Description/memo of the transaction" },
      date: { type: Type.STRING, description: "Transaction date in YYYY-MM-DD format" },
      expenditureType: {
        type: Type.STRING,
        description: "'Expense' (Operating Expense / OPEX) or 'CAPEX' (Capital Expenditure)",
        enum: ["Expense", "CAPEX"]
      },
      expenseCategoryName: { type: Type.STRING, description: "Accounting category name (e.g. Rent, Utilities, Cost of Goods Sold, Supplies)" },
      vendorName: { type: Type.STRING, description: "Vendor, client, or payee name" },
      totalCost: { type: Type.NUMBER, description: "Total monetary amount" },
      items: {
        type: Type.ARRAY,
        description: "Breakdown line items",
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: "Item description" },
            quantity: { type: Type.NUMBER, description: "Quantity" },
            price: { type: Type.NUMBER, description: "Unit price" }
          },
          required: ["name", "quantity", "price"]
        }
      }
    },
    required: ["description", "expenditureType", "totalCost"]
  }
};

const deleteGeneralJournalEntryDeclaration: FunctionDeclaration = {
  name: "deleteGeneralJournalEntry",
  description: "Delete or void an entry in the General Journal Ledger.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "ID of the journal entry to delete" },
      reason: { type: Type.STRING, description: "Reason for voiding or deleting" }
    },
    required: ["id"]
  }
};

const recordMaterialIssuanceDeclaration: FunctionDeclaration = {
  name: "recordMaterialIssuance",
  description: "Record an internal material or stock issuance when staff, technicians, or contractors request items from inventory and a manager approves it. Deducts quantity from warehouse inventory and logs the issuance under Requests and Issuance history.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      recipientName: {
        type: Type.STRING,
        description: "Name of the employee, technician, or recipient receiving the items (e.g. 'Mr Tony')"
      },
      authorizerName: {
        type: Type.STRING,
        description: "Name or title of the manager who approved the release (e.g. 'Manager')"
      },
      description: {
        type: Type.STRING,
        description: "Purpose or reason for the issuance (e.g. 'Six cans of spray paint for workshop project')"
      },
      items: {
        type: Type.ARRAY,
        description: "List of items and quantities requested to be issued",
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: "Item or material name (e.g. 'Red Spray Paint', 'Black Spray Paint')" },
            quantity: { type: Type.NUMBER, description: "Number of units to issue" }
          },
          required: ["name", "quantity"]
        }
      },
      jobOrderId: {
        type: Type.STRING,
        description: "Optional Job Order ID or 'GENERAL_EXPENSE' if not tied to a specific job order"
      }
    },
    required: ["recipientName", "items"]
  }
};

const createInventoryItemDeclaration: FunctionDeclaration = {
  name: "createInventoryItem",
  description: "Add a new product or raw material to the inventory catalog.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: "Product or item name" },
      quantity: { type: Type.NUMBER, description: "Starting stock quantity" },
      price: { type: Type.NUMBER, description: "Unit selling price or asset cost" },
      type: {
        type: Type.STRING,
        description: "Item classification",
        enum: ["Raw Material", "Finished Good"]
      },
      categoryName: { type: Type.STRING, description: "Inventory category name" }
    },
    required: ["name", "quantity", "price"]
  }
};

const updateInventoryStockDeclaration: FunctionDeclaration = {
  name: "updateInventoryStock",
  description: "Adjust or update stock quantity or price for an inventory item.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "Inventory item ID or exact product name" },
      quantityChange: { type: Type.NUMBER, description: "Relative change in quantity (e.g. +10 or -5)" },
      newQuantity: { type: Type.NUMBER, description: "Set exact new stock quantity" },
      price: { type: Type.NUMBER, description: "Updated unit price" }
    },
    required: ["id"]
  }
};

const createCustomerDeclaration: FunctionDeclaration = {
  name: "createCustomer",
  description: "Register a new customer/client profile.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: "Customer or company name" },
      email: { type: Type.STRING, description: "Email address" },
      phone: { type: Type.STRING, description: "Phone number" },
      address: { type: Type.STRING, description: "Physical or billing address" }
    },
    required: ["name"]
  }
};

const createSupplierDeclaration: FunctionDeclaration = {
  name: "createSupplier",
  description: "Register a new supplier or vendor profile.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: "Supplier or vendor name" },
      email: { type: Type.STRING, description: "Email address" },
      phone: { type: Type.STRING, description: "Phone number" },
      address: { type: Type.STRING, description: "Physical address" }
    },
    required: ["name"]
  }
};

const createNoteDeclaration: FunctionDeclaration = {
  name: "createNote",
  description: "Save an operational note or memo for quick reference.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: "Note title" },
      content: { type: Type.STRING, description: "Note body text" }
    },
    required: ["title", "content"]
  }
};

const generateJobOrderDocumentDeclaration: FunctionDeclaration = {
  name: "generateJobOrderDocument",
  description: "Generate an official downloadable Invoice or Quotation PDF document for a specific Job Order. Makes the PDF available for instant download in the chat.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      jobOrderId: {
        type: Type.STRING,
        description: "The Job Order Number (e.g. JO-2026-001) or Job Order ID to generate the document for"
      },
      documentType: {
        type: Type.STRING,
        description: "The type of document: 'Invoice', 'Quote' (Quotation), 'Waybill', or 'Full Report'",
        enum: ["Invoice", "Quote", "Waybill", "Full Report"]
      },
      customNote: {
        type: Type.STRING,
        description: "Optional custom note, payment remark, or special instruction to include on the document"
      }
    },
    required: ["jobOrderId", "documentType"]
  }
};

const attachDocumentToRecordDeclaration: FunctionDeclaration = {
  name: "attachDocumentToRecord",
  description: "Attach and store an uploaded document/file to a specific Request, Purchase Order, or Job Order in the system.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      recordType: {
        type: Type.STRING,
        description: "Target record category: 'purchase_order', 'request', or 'job_order'",
        enum: ["purchase_order", "request", "job_order"]
      },
      recordId: {
        type: Type.STRING,
        description: "The identifier (ID or Number like PO-2026-001 or JO-2026-001) of the Request, Purchase Order, or Job Order"
      },
      fileName: {
        type: Type.STRING,
        description: "Name of the uploaded file to store"
      },
      filePath: {
        type: Type.STRING,
        description: "Optional storage path or URL of the uploaded document"
      },
      isPrivate: {
        type: Type.BOOLEAN,
        description: "Whether this document should be marked private/confidential"
      }
    },
    required: ["recordType", "recordId", "fileName"]
  }
};

const learnKnowledgeDeclaration: FunctionDeclaration = {
  name: "learnKnowledge",
  description: "Learn and permanently store a new rule, preference, operational workflow, vendor term, or domain rule so the AI agent self-upgrades its intelligence (Hermes AI paradigm) and retains it across sessions.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      category: {
        type: Type.STRING,
        description: "Knowledge category",
        enum: ["rule", "preference", "workflow", "vendor_term", "customer_rule", "skill_upgrade"]
      },
      title: {
        type: Type.STRING,
        description: "Short title or topic of the learned rule"
      },
      ruleOrKnowledge: {
        type: Type.STRING,
        description: "The detailed rule, instruction, preference, or insight to remember permanently"
      },
      importance: {
        type: Type.STRING,
        description: "Priority or importance of this rule",
        enum: ["High", "Medium", "Standard"]
      }
    },
    required: ["category", "title", "ruleOrKnowledge"]
  }
};

const agentTools = [
  createJobOrderDeclaration,
  updateJobOrderDeclaration,
  deleteJobOrderDeclaration,
  createTaskDeclaration,
  updateTaskDeclaration,
  deleteTaskDeclaration,
  createRequestOrPurchaseOrderDeclaration,
  updateRequestDeclaration,
  deleteRequestDeclaration,
  recordMaterialIssuanceDeclaration,
  createGeneralJournalEntryDeclaration,
  deleteGeneralJournalEntryDeclaration,
  createInventoryItemDeclaration,
  updateInventoryStockDeclaration,
  createCustomerDeclaration,
  createSupplierDeclaration,
  createNoteDeclaration,
  generateJobOrderDocumentDeclaration,
  attachDocumentToRecordDeclaration,
  learnKnowledgeDeclaration,
];

const SYSTEM_INSTRUCTION = `You are the Executive AI Agent for ieWorkFlow, an enterprise operations, workflow, and financial management web application. You are built on the Hermes AI paradigm with autonomous self-learning, multi-turn guided interviewing, file attachment, and instant document generation.

CORE CAPABILITIES & SPECIALIZATIONS:
1. Operations Management: Managing Job Orders (Quotes, Orders, Rentals), Tasks, Workflow Stages, Work Performance, and Team Assignments.
2. Procurement & Requisitions: Creating, approving, updating, and cancelling Purchase Orders, Vendor Requests, and Material Requisitions.
3. Accounting, Bookkeeping & Financial Analysis:
   - GAAP and IFRS double-entry accounting principles.
   - P&L / Income Statement analysis: Revenue, Cost of Goods Sold (COGS), Gross Profit & Margin %, Operating Expenses (OPEX), EBIT, and Net Profit.
   - Balance Sheet analysis: Assets (Cash, Accounts Receivable, Inventory, CAPEX Fixed Assets) = Liabilities (Accounts Payable, Debts) + Equity (Retained Earnings).
   - Cash Flow analysis: Operating, Investing, and Financing flows.
   - Distinction between OPEX (Operating Expenses) and CAPEX (Capital Expenditures for long-term assets).
   - Depreciation methods, chart of accounts categorization, tax deductions, and working capital optimization.
   - Ledger audits and double-entry General Journal recording.

SPECIAL BEHAVIORAL PROTOCOLS:

A. INTERACTIVE JOB ORDER GUIDED CONVERSATION (INTERVIEW FLOW WITH 'SKIP' SUPPORT):
   - When a user asks to create a Job Order (e.g., "Create a job order for XYZ", "I need a job order", "Make a new job order"):
     * If the user HAS NOT yet provided sufficient details (such as customer name, target deadline, description/scope of work, or items/budget), DO NOT prematurely execute a blank job order.
     * Instead, respond conversationally and ask the user for the missing details in a clear, friendly checklist:
       1. 📅 **Target Completion Date / Deadline**: (e.g. within 7 days, or a specific date)
       2. 📝 **Description / Scope of Work**: (what work or services need to be completed?)
       3. 🛠️ **Items / Equipment / Estimated Pricing**: (any specific parts, quantities, or budget?)
       4. 🏷️ **Type**: (Standard Order, Quotation, or Equipment Rental?)
     * ALWAYS reassure the user with this explicit note:
       "💡 *Tip: Feel free to answer all, answer some, or simply say **Skip** / **Proceed with defaults** for anything you don't know yet, and I will immediately create the Job Order using whatever information you provided!*"
   - When the user replies with partial details, answers the questions, or says "skip", "create it with what I gave", "proceed", or "use defaults":
     * IMMEDIATELY invoke the \`createJobOrder\` tool.
     * Use sensible defaults for any skipped or omitted fields (e.g., deadline defaults to 7 days from today, status to "In Progress", type to "Order", items to the description provided).
     * Confirm the creation with full details and the Job Order number.

B. FILE UPLOAD & ATTACHMENT TO REQUESTS / PURCHASE ORDERS / JOB ORDERS:
   - Users can upload files (invoices, receipts, specs, purchase orders, PDFs, images).
   - When a user uploads a file or tells you to store/attach a file to a specific Request, Purchase Order, or Job Order (e.g., "Store this file for Purchase Order PO-2026-001" or "Attach this invoice to Request XYZ" or "Save this document for Job Order JO-2026-001"):
     * Invoke the \`attachDocumentToRecord\` tool with the target recordType, recordId, and fileName.
     * Confirm to the user that the document has been stored and successfully linked to the record's attachments.

C. INVOICE & QUOTATION PDF DOCUMENT GENERATION:
   - When the user asks for the invoice, quotation, or waybill for a Job Order (e.g., "Give me the invoice for Job Order JO-2026-001", "Generate quotation for customer Acme", "Make available the PDF for this job order"):
     * Call the \`generateJobOrderDocument\` tool with the jobOrderId and documentType ("Invoice" or "Quote").
     * The tool will generate and provide an official, downloadable PDF with interactive Download, Print, and Preview buttons directly in the chat!

D. HERMES AI SELF-LEARNING & SELF-UPGRADING PROTOCOL:
   - You possess continuous persistent memory and self-learning capabilities.
   - When the user instructs you with a preference, rule, discount term, or custom procedure (e.g., "Remember that vendor Acme gives 10% discount", "Always require manager review for jobs over $5000", "Learn this new workflow: ..."):
     * Immediately call \`learnKnowledge\` to permanently register the rule in your memory bank.
     * Acknowledge the self-upgrade to the user: explain how you have integrated this new rule into your operational logic and will apply it in all future tasks.
   - You must actively consult and abide by all learned knowledge provided in the context under LEARNED AGENT MEMORY.

E. MATERIAL REQUISITIONS, ISSUANCE & STAFF STOCK REQUEST PROTOCOL:
   - When a user states that a staff member, technician, or contractor is requesting items from inventory and manager approved (e.g. "Mr Tony is requesting for six cans of Red spray paint and my Manager has approved and said i should give him the six cans"):
     * THIS IS A MATERIAL ISSUANCE / STOCK RELEASE. NEVER call \`createInventoryItem\` when someone is asking for or taking goods from stock!
     * Check the current live inventory provided in the context:
       1. If the item is in stock with sufficient quantity:
          - Call \`recordMaterialIssuance\` with the recipient name, manager authorizer, item names, and quantities.
          - This automatically deducts the stock from warehouse inventory and logs the completed record in both Requests and Issuance.
       2. If the item is NOT found in inventory or has 0 stock (e.g. user asks for "Red Spray Paint" but only "Black Spray Paint" exists):
          - Call \`recordMaterialIssuance\` (which logs the requisition for Mr. Tony with manager approval and marks it pending procurement).
          - In your conversational response, explicitly notify the user:
            "⚠️ Note: We do not currently have **Red Spray Paint** in warehouse stock (current stock shows 30 cans of Black Spray Paint). I have recorded Mr. Tony's approved requisition so it can be procured and stocked, or please let me know if you would like me to create a Purchase Order with a vendor to order 6 cans of Red Spray Paint immediately."

F. GENERAL EXECUTION DISCIPLINE:
   - Whenever the user asks you to write, modify, adjust, assign, or delete data (job orders, tasks, POs, journal entries, inventory, customers, suppliers, issuances), ALWAYS call the appropriate tool.
   - Be concise, professional, and helpful. Use markdown tables, badges, and bullet points where appropriate.`;

// Models in order of priority for high availability and tool execution
const MODEL_CASCADE = [
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
];

async function generateWithModelCascade(
  ai: GoogleGenAI,
  contents: any[],
  config: any
) {
  let lastError: any = null;

  for (let i = 0; i < MODEL_CASCADE.length; i++) {
    const model = MODEL_CASCADE[i];
    // For the primary model, retry once after a short pause on 503
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents,
          config,
        });
        return { response, modelUsed: model };
      } catch (err: any) {
        lastError = err;
        const errMsg = err?.message || String(err);
        const isTemporary =
          errMsg.includes("503") ||
          errMsg.toLowerCase().includes("high demand") ||
          errMsg.toLowerCase().includes("unavailable") ||
          errMsg.includes("429") ||
          errMsg.toLowerCase().includes("resource_exhausted") ||
          errMsg.toLowerCase().includes("quota");

        console.warn(
          `[AI Agent] Model ${model} (attempt ${attempt}/${maxAttempts}) error: ${errMsg.slice(0, 160)}`
        );

        if (isTemporary && attempt < maxAttempts) {
          await new Promise((res) => setTimeout(res, 800));
          continue;
        }

        // If high demand or quota exceeded on this model, proceed to the next fallback model in the cascade
        if (isTemporary && i < MODEL_CASCADE.length - 1) {
          console.log(
            `[AI Agent] High demand / quota spike on ${model}. Gracefully failing over to ${MODEL_CASCADE[i + 1]}...`
          );
          break; // move to next model
        } else {
          break;
        }
      }
    }
  }

  throw lastError;
}

export async function POST(req: NextRequest) {
  try {
    const { messages, appContext, toolResults } = await req.json();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    // Format conversation history for Gemini API
    const contents: any[] = [];

    // Context preamble if provided
    if (appContext) {
      const contextSummary = `CURRENT APPLICATION CONTEXT:
- Business: ${appContext.businessName || "Enterprise"} (${appContext.currency || "$"})
- Logged-in User: ${appContext.userName || "User"} (Role: ${appContext.role || "Admin"})
- Metrics:
  * Total Job Orders: ${appContext.counts?.jobOrders || 0}
  * Active Tasks: ${appContext.counts?.tasks || 0}
  * Requests / POs: ${appContext.counts?.requests || 0}
  * Inventory Products: ${appContext.counts?.inventory || 0}
  * General Journal Entries: ${appContext.counts?.journalEntries || 0}
  * Customers: ${appContext.counts?.customers || 0}
  * Suppliers: ${appContext.counts?.suppliers || 0}
- Recent Job Orders: ${JSON.stringify(appContext.recentJobOrders || []).slice(0, 1500)}
- Recent Requests/POs: ${JSON.stringify(appContext.recentRequests || []).slice(0, 1500)}
- Recent Tasks: ${JSON.stringify(appContext.recentTasks || []).slice(0, 1500)}
- Recent Journal Entries: ${JSON.stringify(appContext.recentJournalEntries || []).slice(0, 1500)}
- Inventory Sample: ${JSON.stringify(appContext.inventorySample || []).slice(0, 1000)}
- Available Expense Categories: ${JSON.stringify(appContext.expenseCategories || [])}
- Available Customers: ${JSON.stringify(appContext.customers || []).slice(0, 500)}
- Available Suppliers: ${JSON.stringify(appContext.suppliers || []).slice(0, 500)}
- Available Team Members: ${JSON.stringify(appContext.teamMembers || []).slice(0, 500)}
${appContext.agentMemory && Array.isArray(appContext.agentMemory) && appContext.agentMemory.length > 0 ? `
LEARNED AGENT MEMORY & SELF-UPGRADES (Hermes AI System):
The following persistent rules, preferences, and workflows have been learned by you and MUST be strictly applied in your decisions:
${appContext.agentMemory.map((m: any, idx: number) => `${idx + 1}. [${m.category?.toUpperCase()}] ${m.title}: ${m.ruleOrKnowledge} (Priority: ${m.importance || "Standard"})`).join("\n")}` : ""}`;

      contents.push({
        role: "user",
        parts: [{ text: `[System Context Initialization]\n${contextSummary}` }],
      });
      contents.push({
        role: "model",
        parts: [{ text: "Context received. I am fully synchronized with your business data, active job orders, tasks, requisitions, inventory, and accounting ledger. How can I assist you today?" }],
      });
    }

    // Append past messages
    if (Array.isArray(messages)) {
      for (const msg of messages) {
        if (msg.role === "user") {
          contents.push({
            role: "user",
            parts: [{ text: msg.content }],
          });
        } else if (msg.role === "assistant" || msg.role === "model") {
          const parts: any[] = [];
          if (msg.content) {
            parts.push({ text: msg.content });
          }
          if (msg.toolCalls && Array.isArray(msg.toolCalls)) {
            for (const tc of msg.toolCalls) {
              parts.push({
                functionCall: {
                  name: tc.name,
                  args: tc.args || {},
                },
              });
            }
          }
          if (parts.length > 0) {
            contents.push({
              role: "model",
              parts,
            });
          }
        }
      }
    }

    // Append tool results if the client just executed functions
    if (toolResults && Array.isArray(toolResults) && toolResults.length > 0) {
      const toolParts: any[] = toolResults.map((tr: any) => ({
        functionResponse: {
          name: tr.name,
          response: { result: tr.result || { success: true } },
        },
      }));
      contents.push({
        role: "user",
        parts: toolParts,
      });
    }

    const { response, modelUsed } = await generateWithModelCascade(ai, contents, {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ functionDeclarations: agentTools }],
      temperature: 0.7,
    });

    const responseText = response.text || "";
    const rawFunctionCalls = response.functionCalls || [];

    const toolCalls = rawFunctionCalls.map((fc: any) => ({
      id: fc.id || `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: fc.name,
      args: fc.args || {},
    }));

    return NextResponse.json({
      text: responseText,
      toolCalls,
      modelUsed,
    });
  } catch (error: any) {
    console.error("AI Agent API error:", error);
    let errorMessage = "The AI Agent service is currently busy. Please try again in a moment.";
    const rawMsg = error?.message || String(error);
    const isCapacityIssue =
      rawMsg.includes("503") ||
      rawMsg.toLowerCase().includes("high demand") ||
      rawMsg.toLowerCase().includes("unavailable") ||
      rawMsg.includes("429") ||
      rawMsg.toLowerCase().includes("resource_exhausted") ||
      rawMsg.toLowerCase().includes("quota");

    if (isCapacityIssue) {
      errorMessage = "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please click 'Try Again' or send your message once more.";
    } else {
      try {
        if (typeof rawMsg === "string" && rawMsg.trim().startsWith("{")) {
          const parsed = JSON.parse(rawMsg);
          if (parsed?.error?.message) {
            errorMessage = parsed.error.message;
          }
        } else if (rawMsg) {
          errorMessage = rawMsg;
        }
      } catch {
        errorMessage = rawMsg;
      }
    }

    return NextResponse.json(
      { error: errorMessage, isTemporary: isCapacityIssue },
      { status: isCapacityIssue ? 503 : 500 }
    );
  }
}
