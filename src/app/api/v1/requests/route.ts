import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, unauthorizedResponse } from "@/lib/api-auth";
import { db } from "@/lib/firebase";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query, 
  where, 
  limit as firestoreLimit 
} from "firebase/firestore";
import type { Request, RequestItem } from "@/lib/types";
import { syncRequestItemsWithInventory } from "@/lib/inventory-reversal-utils";

export const dynamic = "force-dynamic";

// Helper for PO Generation
function generateNextPoNumber(existingPoNumbers: string[]): string {
  const currentYear = new Date().getFullYear();
  let maxSeq = 0;
  for (const po of existingPoNumbers) {
    if (typeof po === "string" && po.includes(`PO-${currentYear}-`)) {
      const parts = po.split("-");
      const seq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(3, "0");
  return `PO-${currentYear}-${nextSeq}`;
}

// GET /api/v1/requests - Query Requisitions and Purchase Orders
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  const { searchParams } = req.nextUrl;
  const typeFilter = searchParams.get("type"); // 'FOR_STOCK', 'FROM_STOCK', 'GENERAL_EXPENSE'
  const statusFilter = searchParams.get("status"); // 'Pending', 'Approved', 'Completed'
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const limitCount = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);

  try {
    const q = query(
      collection(db, "requests"),
      where("businessId", "==", auth.businessId),
      firestoreLimit(limitCount)
    );
    const snap = await getDocs(q);

    let requests: Request[] = [];
    snap.forEach((d) => {
      requests.push({ ...(d.data() as Request), id: d.id });
    });

    if (typeFilter) {
      requests = requests.filter((r) => r.requestAssociation === typeFilter);
    }
    if (statusFilter) {
      requests = requests.filter((r) => r.status === statusFilter);
    }
    if (search) {
      requests = requests.filter(
        (r) =>
          (r.purchaseOrderNumber || "").toLowerCase().includes(search) ||
          (r.description || "").toLowerCase().includes(search) ||
          (r.vendorName || "").toLowerCase().includes(search) ||
          (r.items || []).some((it) => (it.name || "").toLowerCase().includes(search))
      );
    }

    return NextResponse.json({
      success: true,
      businessId: auth.businessId,
      count: requests.length,
      requests,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("GET /api/v1/requests Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch requests." },
      { status: 500 }
    );
  }
}

// POST /api/v1/requests - Create a Purchase or Material Requisition
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "At least one item is required in the 'items' array." },
        { status: 400 }
      );
    }

    const associationType: string = (body.requestAssociation || body.type || "FOR_STOCK").toUpperCase();
    const isFromStock = associationType === "FROM_STOCK";
    const isForStock = associationType === "FOR_STOCK";

    // Format Items
    let formattedItems: RequestItem[] = rawItems.map((it: any, idx: number) => {
      const itemObj: RequestItem = {
        id: it.id || `item_${Date.now()}_${idx}`,
        name: (it.name || it.description || "").trim(),
        quantity: Number(it.quantity) || 1,
        price: isFromStock ? 0 : Number(it.price) || 0,
        inventoryItemId: it.inventoryItemId || null,
      };
      if (isFromStock) {
        itemObj.utilizedQuantity = Number(it.quantity) || 1;
      }
      return itemObj;
    });

    // Auto-sync items with Out of Stock table
    const syncRes = await syncRequestItemsWithInventory({
      updatedItems: formattedItems,
      requestAssociation: associationType,
      businessId: auth.businessId,
      defaultCategoryId: "uncategorized",
    });
    formattedItems = syncRes.updatedItems;

    // Fetch existing POs for sequential numbering
    const poSnap = await getDocs(
      query(collection(db, "requests"), where("businessId", "==", auth.businessId))
    );
    const existingPos = poSnap.docs.map((d) => (d.data() as Request).purchaseOrderNumber || "");
    const poNumber = body.purchaseOrderNumber || generateNextPoNumber(existingPos);

    const totalCost = isFromStock
      ? 0
      : formattedItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

    const initialStatus = body.status || (isFromStock ? "Approved" : "Pending");

    const newRequestPayload = JSON.parse(JSON.stringify({
      purchaseOrderNumber: poNumber,
      requestAssociation: associationType,
      date: body.date || new Date().toISOString(),
      requestedById: body.requestedById || "api-agent",
      requesterName: body.requesterName || "API Agent",
      vendorName: isFromStock ? "—" : (body.vendorName || "Direct Vendor"),
      status: initialStatus,
      paymentStatus: isFromStock ? "—" : (body.paymentStatus || "Unpaid"),
      payments: body.payments || [],
      items: formattedItems,
      totalCost,
      currency: body.currency || "NGN",
      description: body.description || `${associationType} requisition with ${formattedItems.length} item(s)`,
      businessId: auth.businessId,
      isPurchaseForStock: isForStock,
      isStockRequisition: isFromStock,
      isMovedFromStock: false,
      isMovedToInventory: false,
      createdAt: new Date().toISOString(),
    }));

    const docRef = await addDoc(collection(db, "requests"), newRequestPayload);

    return NextResponse.json({
      success: true,
      message: `Request #${poNumber} (${associationType}) created successfully.`,
      request: { id: docRef.id, ...newRequestPayload },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("POST /api/v1/requests Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create request." },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/requests - Update request status or fields
export async function PATCH(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const id = body.id || req.nextUrl.searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Missing request 'id'." },
        { status: 400 }
      );
    }

    const docRef = doc(db, "requests", id);
    const snap = await getDoc(docRef);

    if (!snap.exists()) {
      return NextResponse.json(
        { success: false, error: `Request with ID "${id}" does not exist.` },
        { status: 404 }
      );
    }

    const currentReq = snap.data() as Request;
    const updates: Record<string, any> = {
      updatedAt: new Date().toISOString(),
    };

    if (body.status) updates.status = body.status;
    if (body.paymentStatus) updates.paymentStatus = body.paymentStatus;
    if (body.description) updates.description = body.description;
    if (body.vendorName) updates.vendorName = body.vendorName;

    await updateDoc(docRef, updates);

    return NextResponse.json({
      success: true,
      message: `Request #${currentReq.purchaseOrderNumber || id} updated successfully.`,
      request: { ...currentReq, ...updates, id },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("PATCH /api/v1/requests Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update request." },
      { status: 500 }
    );
  }
}
