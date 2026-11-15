import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Handle CORS preflight for MCP and API routes
  if (req.method === "OPTIONS") {
    const response = new NextResponse(null, { status: 204 });
    response.headers.set("Access-Control-Allow-Origin", "*");
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key, mcp-session-id, *");
    return response;
  }

  // Intercept POST or SSE requests to root "/" and rewrite to "/api/mcp"
  if (pathname === "/") {
    const isMcpOrApiRequest =
      req.method === "POST" ||
      req.headers.get("accept")?.includes("text/event-stream") ||
      req.headers.get("content-type")?.includes("application/json") ||
      req.headers.has("x-api-key") ||
      req.headers.get("authorization")?.toLowerCase().startsWith("bearer ");

    if (isMcpOrApiRequest) {
      return NextResponse.rewrite(new URL("/api/mcp", req.url));
    }
  }

  // Rewrite /sse to /api/mcp
  if (pathname === "/sse") {
    return NextResponse.rewrite(new URL("/api/mcp", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/sse", "/api/mcp", "/api/v1/:path*"],
};
