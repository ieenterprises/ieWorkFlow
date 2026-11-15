import { NextRequest, NextResponse } from "next/server";
import { getOrCreateBusinessApiKey, rotateBusinessApiKey, unauthorizedResponse } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const businessId = req.nextUrl.searchParams.get("businessId");

  if (!businessId) {
    return unauthorizedResponse("Missing businessId query parameter.", 400);
  }

  try {
    const apiKey = await getOrCreateBusinessApiKey(businessId);
    return NextResponse.json({
      success: true,
      businessId,
      apiKey,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to retrieve API Key." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const businessId = body.businessId || req.nextUrl.searchParams.get("businessId");

    if (!businessId) {
      return unauthorizedResponse("Missing businessId.", 400);
    }

    const newKey = await rotateBusinessApiKey(businessId);
    return NextResponse.json({
      success: true,
      message: "API Key rotated successfully.",
      businessId,
      apiKey: newKey,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to rotate API Key." },
      { status: 500 }
    );
  }
}
