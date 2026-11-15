#!/usr/bin/env node

/**
 * ieWorkFlow CLI & MCP (Model Context Protocol) Server
 * 
 * Usage:
 *   1. CLI Mode:
 *      node scripts/ieworkflow-tool.mjs inventory list
 *      node scripts/ieworkflow-tool.mjs inventory add --name "Gloves" --qty 100 --price 1500
 *      node scripts/ieworkflow-tool.mjs requests list --status Pending
 *      node scripts/ieworkflow-tool.mjs requests create --type FOR_STOCK --items "Paint:5:5000"
 *      node scripts/ieworkflow-tool.mjs jobs list
 *      node scripts/ieworkflow-tool.mjs jobs create --customer "Shell" --desc "Fabricate flanges"
 * 
 *   2. MCP Server Mode (for AI Agents like Claude Desktop, Antigravity, etc.):
 *      node scripts/ieworkflow-tool.mjs --mcp
 */

import readline from "node:readline";

const API_BASE_URL = (process.env.IEWORKFLOW_API_URL || "http://localhost:3000").replace(/\/$/, "");
const API_KEY = process.env.IEWORKFLOW_API_KEY || "";

// Extract CLI flag for API Key if provided (--apiKey <key> or --key <key>)
const cliKey = (() => {
  const idx = process.argv.indexOf("--apiKey");
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--")) return process.argv[idx + 1];
  const idx2 = process.argv.indexOf("--key");
  if (idx2 !== -1 && process.argv[idx2 + 1] && !process.argv[idx2 + 1].startsWith("--")) return process.argv[idx2 + 1];
  return "";
})();

// HTTP API Client Helper
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const keyToUse = options.apiKey || API_KEY || cliKey;
  const headers = {
    "Content-Type": "application/json",
    ...(keyToUse ? { "x-api-key": keyToUse } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}: ${res.statusText}`);
  }
  return data;
}

// =========================================================================
// 1. MCP (MODEL CONTEXT PROTOCOL) SERVER IMPLEMENTATION
// =========================================================================

const MCP_TOOLS = [
  {
    name: "ieworkflow_get_inventory",
    description: "List store inventory items. Can filter for out-of-stock items, in-stock items, or search by keyword.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Search term for item name" },
        outOfStock: { type: "boolean", description: "Set true to get only out-of-stock items (quantity <= 0)" },
        inStock: { type: "boolean", description: "Set true to get only items currently in stock" },
        limit: { type: "number", description: "Maximum number of items to return (default 50)" }
      }
    }
  },
  {
    name: "ieworkflow_create_inventory_item",
    description: "Add a new item directly into warehouse inventory.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Name of the inventory item" },
        quantity: { type: "number", description: "Initial quantity in stock (default 0)" },
        price: { type: "number", description: "Unit price or cost" },
        inventoryCategoryId: { type: "string", description: "Category ID (optional, defaults to uncategorized)" },
        isNonCurrentAsset: { type: "boolean", description: "True if this is a CAPEX fixed asset" }
      },
      required: ["name"]
    }
  },
  {
    name: "ieworkflow_update_inventory_stock",
    description: "Update the stock count or unit price of an inventory item.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "The inventory item document ID" },
        quantity: { type: "number", description: "Set absolute quantity" },
        deltaQuantity: { type: "number", description: "Adjust quantity by +X or -X" },
        price: { type: "number", description: "Update unit price" },
        reason: { type: "string", description: "Audit reason for the stock adjustment" }
      },
      required: ["id"]
    }
  },
  {
    name: "ieworkflow_list_requests",
    description: "List material requisitions and purchase orders. Filter by type (FOR_STOCK, FROM_STOCK, GENERAL_EXPENSE) or status (Pending, Approved, Completed).",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["FOR_STOCK", "FROM_STOCK", "GENERAL_EXPENSE"], description: "Type of requisition" },
        status: { type: "string", enum: ["Pending", "Approved", "Completed"], description: "Requisition status" },
        search: { type: "string", description: "Search by PO number, item name, or vendor" }
      }
    }
  },
  {
    name: "ieworkflow_create_request",
    description: "Create a new purchase order or material requisition. Automatically synchronizes items with the Out of Stock table.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["FOR_STOCK", "FROM_STOCK", "GENERAL_EXPENSE"], description: "Requisition type" },
        description: { type: "string", description: "Description or purpose of the request" },
        vendorName: { type: "string", description: "Vendor name (for FOR_STOCK or GENERAL_EXPENSE)" },
        items: {
          type: "array",
          description: "List of items in the request",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Item name" },
              quantity: { type: "number", description: "Item quantity" },
              price: { type: "number", description: "Item unit price" }
            },
            required: ["name", "quantity"]
          }
        }
      },
      required: ["type", "items"]
    }
  },
  {
    name: "ieworkflow_process_stock_in",
    description: "Stock in items from an approved FOR_STOCK purchase order into warehouse inventory. Automatically cleans up unsupplied items from the Out of Stock table.",
    inputSchema: {
      type: "object",
      properties: {
        requestId: { type: "string", description: "The ID of the purchase order to stock in" },
        recipientName: { type: "string", description: "Name of the storekeeper or staff receiving the stock" }
      },
      required: ["requestId"]
    }
  },
  {
    name: "ieworkflow_process_stock_out",
    description: "Issue out materials from warehouse inventory for a staff member or job order.",
    inputSchema: {
      type: "object",
      properties: {
        requestId: { type: "string", description: "The ID of the store issue request" },
        recipientName: { type: "string", description: "Name of the staff member receiving the materials" }
      },
      required: ["requestId"]
    }
  },
  {
    name: "ieworkflow_list_job_orders",
    description: "Query Job Orders (Quotes, Orders, Rentals) with their status and line items.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "Job status (e.g. 'Not Started', 'In Progress', 'Completed')" },
        type: { type: "string", enum: ["Order", "Quote", "Rental"], description: "Type of job order" },
        customer: { type: "string", description: "Filter by customer/client name" }
      }
    }
  },
  {
    name: "ieworkflow_create_job_order",
    description: "Create a new Job Order in ieWorkFlow for a client.",
    inputSchema: {
      type: "object",
      properties: {
        customerName: { type: "string", description: "Client or customer company name" },
        type: { type: "string", enum: ["Order", "Quote", "Rental"], description: "Type of job order" },
        deadline: { type: "string", description: "Completion deadline in YYYY-MM-DD format" },
        generalRemark: { type: "string", description: "Scope of work, remarks, or job details" },
        items: {
          type: "array",
          description: "List of items or services",
          items: {
            type: "object",
            properties: {
              description: { type: "string", description: "Part or service description" },
              quantity: { type: "number", description: "Quantity" },
              price: { type: "number", description: "Unit price" }
            },
            required: ["description", "quantity"]
          }
        }
      },
      required: ["customerName"]
    }
  }
];

async function handleMcpToolCall(name, args) {
  switch (name) {
    case "ieworkflow_get_inventory": {
      const params = new URLSearchParams();
      if (args.search) params.set("search", args.search);
      if (args.outOfStock) params.set("outOfStock", "true");
      if (args.inStock) params.set("inStock", "true");
      if (args.limit) params.set("limit", String(args.limit));
      return await apiRequest(`/api/v1/inventory?${params.toString()}`);
    }
    case "ieworkflow_create_inventory_item": {
      return await apiRequest("/api/v1/inventory", {
        method: "POST",
        body: args,
      });
    }
    case "ieworkflow_update_inventory_stock": {
      return await apiRequest("/api/v1/inventory", {
        method: "PATCH",
        body: args,
      });
    }
    case "ieworkflow_list_requests": {
      const params = new URLSearchParams();
      if (args.type) params.set("type", args.type);
      if (args.status) params.set("status", args.status);
      if (args.search) params.set("search", args.search);
      return await apiRequest(`/api/v1/requests?${params.toString()}`);
    }
    case "ieworkflow_create_request": {
      return await apiRequest("/api/v1/requests", {
        method: "POST",
        body: args,
      });
    }
    case "ieworkflow_process_stock_in": {
      return await apiRequest("/api/v1/stock-movement", {
        method: "POST",
        body: { action: "stock_in", ...args },
      });
    }
    case "ieworkflow_process_stock_out": {
      return await apiRequest("/api/v1/stock-movement", {
        method: "POST",
        body: { action: "stock_out", ...args },
      });
    }
    case "ieworkflow_list_job_orders": {
      const params = new URLSearchParams();
      if (args.status) params.set("status", args.status);
      if (args.type) params.set("type", args.type);
      if (args.customer) params.set("customer", args.customer);
      return await apiRequest(`/api/v1/job-orders?${params.toString()}`);
    }
    case "ieworkflow_create_job_order": {
      return await apiRequest("/api/v1/job-orders", {
        method: "POST",
        body: args,
      });
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function runMcpServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });

  const sendResponse = (response) => {
    process.stdout.write(JSON.stringify(response) + "\n");
  };

  rl.on("line", async (line) => {
    if (!line.trim()) return;

    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }

    const { id, method, params } = message;

    if (method === "initialize") {
      sendResponse({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: "ieworkflow-mcp-server",
            version: "1.0.0",
          },
        },
      });
      return;
    }

    if (method === "notifications/initialized") {
      return;
    }

    if (method === "tools/list") {
      sendResponse({
        jsonrpc: "2.0",
        id,
        result: {
          tools: MCP_TOOLS,
        },
      });
      return;
    }

    if (method === "tools/call") {
      try {
        const { name, arguments: toolArgs } = params;
        const result = await handleMcpToolCall(name, toolArgs || {});
        sendResponse({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(result, null, 2),
              },
            ],
          },
        });
      } catch (err) {
        sendResponse({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32000,
            message: err.message || "Tool execution failed",
          },
        });
      }
      return;
    }

    if (id !== undefined) {
      sendResponse({
        jsonrpc: "2.0",
        id,
        error: {
          code: -32601,
          message: `Method not found: ${method}`,
        },
      });
    }
  });
}

// =========================================================================
// 2. CLI MODE IMPLEMENTATION
// =========================================================================

function printHelp() {
  console.log(`
\x1b[36m===============================================================\x1b[0m
\x1b[1m\x1b[32mieWorkFlow CLI & MCP Integration Tool\x1b[0m
\x1b[36m===============================================================\x1b[0m

API Server: ${API_BASE_URL}
API Key:    ${API_KEY ? "CONFIGURED (" + API_KEY.slice(0, 12) + "...)" : "\x1b[33mNOT SET (export IEWORKFLOW_API_KEY=...)\x1b[0m"}

\x1b[1mCOMMANDS:\x1b[0m
  \x1b[33m--mcp\x1b[0m                                 Launch Model Context Protocol Server over stdio

  \x1b[32minventory list\x1b[0m [--out-of-stock]         List all inventory items
  \x1b[32minventory add\x1b[0m --name "Item" --qty 10    Add a new inventory item
  \x1b[32minventory update\x1b[0m --id <id> --qty 20     Update an inventory item's stock

  \x1b[32mrequests list\x1b[0m [--status Pending]         List requisitions & purchase orders
  \x1b[32mrequests create\x1b[0m --type FOR_STOCK ...      Create a new material / purchase request

  \x1b[32mjobs list\x1b[0m [--customer "Name"]           List Job Orders
  \x1b[32mjobs create\x1b[0m --customer "Name" ...       Create a new Job Order

  \x1b[32mstock-in\x1b[0m --req <id>                      Stock in items from a purchase order
  \x1b[32mstock-out\x1b[0m --req <id> --to "Staff"        Issue items out of warehouse

\x1b[1mENVIRONMENT VARIABLES:\x1b[0m
  IEWORKFLOW_API_URL    Base URL of your web app (default: http://localhost:3000)
  IEWORKFLOW_API_KEY    Your Single API Key from Settings > API & AI Agent
`);
}

async function runCli() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "--help" || command === "-h" || command === "help") {
    printHelp();
    return;
  }

  // Parse key-value flags (--flag value)
  const getFlag = (flagName) => {
    const idx = args.indexOf(flagName);
    if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith("--")) {
      return args[idx + 1];
    }
    return null;
  };
  const hasFlag = (flagName) => args.includes(flagName);

  try {
    if (command === "health") {
      const res = await apiRequest("/api/v1/health");
      console.log("\x1b[32m✔ ieWorkFlow API Status:\x1b[0m", JSON.stringify(res, null, 2));
      return;
    }

    if (command === "inventory") {
      const sub = args[1] || "list";
      if (sub === "list") {
        const outOfStock = hasFlag("--out-of-stock");
        const search = getFlag("--search");
        const params = new URLSearchParams();
        if (outOfStock) params.set("outOfStock", "true");
        if (search) params.set("search", search);

        const res = await apiRequest(`/api/v1/inventory?${params.toString()}`);
        console.log(`\n\x1b[1m📦 Store Inventory (${res.summary.totalItems} total, ${res.summary.outOfStockCount} out of stock):\x1b[0m`);
        console.table(
          res.items.map((i) => ({
            ID: i.id.slice(0, 10),
            Name: i.name,
            Stock: i.quantity,
            Price: i.price,
            Status: i.quantity <= 0 ? "OUT OF STOCK" : "In Stock",
          }))
        );
      } else if (sub === "add") {
        const name = getFlag("--name");
        const qty = Number(getFlag("--qty") || 0);
        const price = Number(getFlag("--price") || 0);
        if (!name) {
          console.error("\x1b[31mError: --name is required.\x1b[0m");
          return;
        }
        const res = await apiRequest("/api/v1/inventory", {
          method: "POST",
          body: { name, quantity: qty, price },
        });
        console.log("\x1b[32m✔ Inventory Item Created:\x1b[0m", res.message);
      }
      return;
    }

    if (command === "requests") {
      const sub = args[1] || "list";
      if (sub === "list") {
        const status = getFlag("--status");
        const type = getFlag("--type");
        const params = new URLSearchParams();
        if (status) params.set("status", status);
        if (type) params.set("type", type);

        const res = await apiRequest(`/api/v1/requests?${params.toString()}`);
        console.log(`\n\x1b[1m📝 Requisitions (${res.count} records):\x1b[0m`);
        console.table(
          res.requests.map((r) => ({
            PO: r.purchaseOrderNumber || r.id.slice(0, 8),
            Type: r.requestAssociation || "FOR_STOCK",
            Vendor: r.vendorName || "—",
            Status: r.status,
            Cost: r.totalCost,
            Items: (r.items || []).map((it) => `${it.name} (x${it.quantity})`).join(", "),
          }))
        );
      } else if (sub === "create") {
        const type = getFlag("--type") || "FOR_STOCK";
        const desc = getFlag("--desc") || "API Request";
        const itemsArg = getFlag("--items"); // format: "Gloves:10:1500,Paint:2:8000"
        if (!itemsArg) {
          console.error('\x1b[31mError: --items is required (e.g. --items "Gloves:10:1500,Paint:2:8000")\x1b[0m');
          return;
        }
        const items = itemsArg.split(",").map((raw, idx) => {
          const [name, qty, price] = raw.split(":");
          return {
            id: `item_${Date.now()}_${idx}`,
            name: name.trim(),
            quantity: Number(qty) || 1,
            price: Number(price) || 0,
          };
        });

        const res = await apiRequest("/api/v1/requests", {
          method: "POST",
          body: { type, description: desc, items },
        });
        console.log("\x1b[32m✔ Request Created:\x1b[0m", res.message);
      }
      return;
    }

    if (command === "jobs") {
      const sub = args[1] || "list";
      if (sub === "list") {
        const customer = getFlag("--customer");
        const status = getFlag("--status");
        const params = new URLSearchParams();
        if (customer) params.set("customer", customer);
        if (status) params.set("status", status);

        const res = await apiRequest(`/api/v1/job-orders?${params.toString()}`);
        console.log(`\n\x1b[1m⚙️ Job Orders (${res.count} records):\x1b[0m`);
        console.table(
          res.jobOrders.map((j) => ({
            JobNumber: j.jobOrderNumber,
            Customer: j.customerName,
            Type: j.type,
            Status: j.status,
            Deadline: (j.deadline || "").slice(0, 10),
            Items: (j.items || []).length,
          }))
        );
      } else if (sub === "create") {
        const customerName = getFlag("--customer");
        const desc = getFlag("--desc") || "General Workshop Order";
        const type = getFlag("--type") || "Order";
        if (!customerName) {
          console.error("\x1b[31mError: --customer is required.\x1b[0m");
          return;
        }
        const res = await apiRequest("/api/v1/job-orders", {
          method: "POST",
          body: {
            customerName,
            type,
            generalRemark: desc,
            items: [{ description: desc, quantity: 1, price: 0 }],
          },
        });
        console.log("\x1b[32m✔ Job Order Created:\x1b[0m", res.message);
      }
      return;
    }

    if (command === "stock-in") {
      const reqId = getFlag("--req") || getFlag("--reqId");
      if (!reqId) {
        console.error("\x1b[31mError: --req <id> is required.\x1b[0m");
        return;
      }
      const res = await apiRequest("/api/v1/stock-movement", {
        method: "POST",
        body: { action: "stock_in", requestId: reqId },
      });
      console.log("\x1b[32m✔ Stock In Completed:\x1b[0m", res.message);
      return;
    }

    if (command === "stock-out") {
      const reqId = getFlag("--req") || getFlag("--reqId");
      const to = getFlag("--to") || "Staff Member";
      if (!reqId) {
        console.error("\x1b[31mError: --req <id> is required.\x1b[0m");
        return;
      }
      const res = await apiRequest("/api/v1/stock-movement", {
        method: "POST",
        body: { action: "stock_out", requestId: reqId, recipientName: to },
      });
      console.log("\x1b[32m✔ Stock Out Completed:\x1b[0m", res.message);
      return;
    }

    console.error(`\x1b[31mUnknown command: ${command}\x1b[0m. Run 'node scripts/ieworkflow-tool.mjs --help' for usage.`);
  } catch (err) {
    console.error("\x1b[31mCommand Failed:\x1b[0m", err.message);
  }
}

// Entrypoint Dispatcher
if (process.argv.includes("--mcp")) {
  runMcpServer();
} else {
  runCli();
}
