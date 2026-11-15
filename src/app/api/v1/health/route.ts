import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json(
      {
        status: "unauthorized",
        error: auth.error,
        help: "Pass your API Key in the 'x-api-key' header or 'Authorization: Bearer <key>'.",
      },
      { status: auth.status || 401 }
    );
  }

  return NextResponse.json({
    status: "ok",
    version: "v1",
    service: "ieWorkFlow REST API",
    businessId: auth.businessId,
    businessName: auth.businessName,
    timestamp: new Date().toISOString(),
    endpoints: {
      inventory: "/api/v1/inventory",
      requests: "/api/v1/requests",
      jobOrders: "/api/v1/job-orders",
      stockMovement: "/api/v1/stock-movement",
    },
  });
}
