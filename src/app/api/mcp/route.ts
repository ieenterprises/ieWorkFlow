import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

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
        limit: { type: "number", description: "Maximum number of items to return (default 50)" },
      },
    },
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
        isNonCurrentAsset: { type: "boolean", description: "True if this is a CAPEX fixed asset" },
      },
      required: ["name"],
    },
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
        reason: { type: "string", description: "Audit reason for the stock adjustment" },
      },
      required: ["id"],
    },
  },
  {
    name: "ieworkflow_list_requests",
    description: "List material requisitions and purchase orders. Filter by type (FOR_STOCK, FROM_STOCK, GENERAL_EXPENSE) or status (Pending, Approved, Completed).",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["FOR_STOCK", "FROM_STOCK", "GENERAL_EXPENSE"], description: "Type of requisition" },
        status: { type: "string", enum: ["Pending", "Approved", "Completed"], description: "Requisition status" },
        search: { type: "string", description: "Search by PO number, item name, or vendor" },
      },
    },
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
              price: { type: "number", description: "Item unit price" },
            },
            required: ["name", "quantity"],
          },
        },
      },
      required: ["type", "items"],
    },
  },
  {
    name: "ieworkflow_process_stock_in",
    description: "Stock in items from an approved FOR_STOCK purchase order into warehouse inventory. Automatically cleans up unsupplied items from the Out of Stock table.",
    inputSchema: {
      type: "object",
      properties: {
        requestId: { type: "string", description: "The ID or PO number of the purchase order to stock in" },
        recipientName: { type: "string", description: "Name of the storekeeper or staff receiving the stock" },
      },
      required: ["requestId"],
    },
  },
  {
    name: "ieworkflow_process_stock_out",
    description: "Issue out materials from warehouse inventory for a staff member or job order.",
    inputSchema: {
      type: "object",
      properties: {
        requestId: { type: "string", description: "The ID or PO number of the store issue request" },
        recipientName: { type: "string", description: "Name of the staff member receiving the materials" },
      },
      required: ["requestId"],
    },
  },
  {
    name: "ieworkflow_list_job_orders",
    description: "Query Job Orders (Quotes, Orders, Rentals) with their status and line items.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "Job status (e.g. 'Not Started', 'In Progress', 'Completed')" },
        type: { type: "string", enum: ["Order", "Quote", "Rental"], description: "Type of job order" },
        customer: { type: "string", description: "Filter by customer/client name" },
      },
    },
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
              price: { type: "number", description: "Unit price" },
            },
            required: ["description", "quantity"],
          },
        },
      },
      required: ["customerName"],
    },
  },
];

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PUT, DELETE",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, mcp-session-id, *",
  };
}

// OPTIONS: Preflight check
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

// GET: Server info or SSE stream initiation
export async function GET(req: NextRequest) {
  const accept = req.headers.get("accept") || "";

  // If client requests Server-Sent Events (SSE)
  if (accept.includes("text/event-stream")) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        const endpointUrl = `/api/mcp`;
        controller.enqueue(encoder.encode(`event: endpoint\ndata: ${endpointUrl}\n\n`));
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        ...corsHeaders(),
      },
    });
  }

  // Standard GET info
  return NextResponse.json(
    {
      status: "ok",
      name: "ieWorkFlow Remote MCP Server",
      version: "1.0.0",
      protocolVersion: "2024-11-05",
      transport: "HTTP/SSE",
      toolsCount: MCP_TOOLS.length,
      tools: MCP_TOOLS.map((t) => t.name),
      help: "Send a JSON-RPC 2.0 POST request to this endpoint with method 'initialize', 'tools/list', or 'tools/call'.",
    },
    { headers: corsHeaders() }
  );
}

// POST: JSON-RPC 2.0 Message Dispatcher
export async function POST(req: NextRequest) {
  let body: any = null;
  try {
    body = await req.json();
  } catch (_) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: Invalid JSON" } },
      { status: 400, headers: corsHeaders() }
    );
  }

  const { jsonrpc, id, method, params } = body || {};

  // 1. MCP Handshake: initialize
  // Note: During initial connection verification, client handshake is accepted
  if (method === "initialize") {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: id ?? 1,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: "ieworkflow",
            version: "1.0.0",
          },
        },
      },
      { headers: corsHeaders() }
    );
  }

  // 2. Notification: initialized
  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 204, headers: corsHeaders() });
  }

  // 3. Ping
  if (method === "ping") {
    return NextResponse.json(
      { jsonrpc: "2.0", id: id ?? 1, result: {} },
      { headers: corsHeaders() }
    );
  }

  // 4. Authenticate for operational methods (tools/list, tools/call)
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: id ?? null,
        error: {
          code: -32001,
          message: auth.error || "Authentication failed. Pass your ieWorkFlow API Key.",
        },
      },
      { status: 401, headers: corsHeaders() }
    );
  }

  // 5. tools/list
  if (method === "tools/list") {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: id ?? 1,
        result: {
          tools: MCP_TOOLS,
        },
      },
      { headers: corsHeaders() }
    );
  }

  // 6. tools/call
  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    const origin = req.nextUrl.origin;
    const apiKey =
      req.headers.get("x-api-key") ||
      (req.headers.get("authorization")?.startsWith("Bearer ")
        ? req.headers.get("authorization")?.substring(7).trim()
        : "") ||
      req.nextUrl.searchParams.get("apiKey") ||
      "";

    try {
      const toolResult = await executeTool(origin, apiKey, toolName, toolArgs);
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: id ?? 1,
          result: {
            content: [
              {
                type: "text",
                text: typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult, null, 2),
              },
            ],
            isError: false,
          },
        },
        { headers: corsHeaders() }
      );
    } catch (err: any) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: id ?? 1,
          result: {
            content: [
              {
                type: "text",
                text: `Error executing ${toolName}: ${err.message}`,
              },
            ],
            isError: true,
          },
        },
        { headers: corsHeaders() }
      );
    }
  }

  // Unsupported method
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code: -32601, message: `Method not found: ${method}` },
    },
    { status: 404, headers: corsHeaders() }
  );
}

// Tool Execution Dispatcher
async function executeTool(origin: string, apiKey: string, name: string, args: any) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(apiKey ? { "x-api-key": apiKey } : {}),
  };

  switch (name) {
    case "ieworkflow_get_inventory": {
      const params = new URLSearchParams();
      if (args.search) params.set("search", args.search);
      if (args.outOfStock) params.set("outOfStock", "true");
      if (args.inStock) params.set("inStock", "true");
      if (args.limit) params.set("limit", String(args.limit));
      const res = await fetch(`${origin}/api/v1/inventory?${params.toString()}`, { headers });
      return await res.json();
    }

    case "ieworkflow_create_inventory_item": {
      const res = await fetch(`${origin}/api/v1/inventory`, {
        method: "POST",
        headers,
        body: JSON.stringify(args),
      });
      return await res.json();
    }

    case "ieworkflow_update_inventory_stock": {
      const res = await fetch(`${origin}/api/v1/inventory`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(args),
      });
      return await res.json();
    }

    case "ieworkflow_list_requests": {
      const params = new URLSearchParams();
      if (args.type) params.set("type", args.type);
      if (args.status) params.set("status", args.status);
      if (args.search) params.set("search", args.search);
      const res = await fetch(`${origin}/api/v1/requests?${params.toString()}`, { headers });
      return await res.json();
    }

    case "ieworkflow_create_request": {
      const res = await fetch(`${origin}/api/v1/requests`, {
        method: "POST",
        headers,
        body: JSON.stringify(args),
      });
      return await res.json();
    }

    case "ieworkflow_process_stock_in": {
      const res = await fetch(`${origin}/api/v1/stock-movement`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "stock_in", ...args }),
      });
      return await res.json();
    }

    case "ieworkflow_process_stock_out": {
      const res = await fetch(`${origin}/api/v1/stock-movement`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "stock_out", ...args }),
      });
      return await res.json();
    }

    case "ieworkflow_list_job_orders": {
      const params = new URLSearchParams();
      if (args.status) params.set("status", args.status);
      if (args.type) params.set("type", args.type);
      if (args.customer) params.set("customer", args.customer);
      const res = await fetch(`${origin}/api/v1/job-orders?${params.toString()}`, { headers });
      return await res.json();
    }

    case "ieworkflow_create_job_order": {
      const res = await fetch(`${origin}/api/v1/job-orders`, {
        method: "POST",
        headers,
        body: JSON.stringify(args),
      });
      return await res.json();
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
