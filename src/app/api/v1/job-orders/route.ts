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
import type { JobOrder, JobOrderItem } from "@/lib/types";

export const dynamic = "force-dynamic";

// Helper to generate sequential Job Order numbers
function generateJobOrderNumber(existingJobNumbers: string[]): string {
  const now = new Date();
  const yearSuffix = String(now.getFullYear()).slice(-2);
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `IOS-${month}-${yearSuffix}-`;

  let maxSeq = 200;
  for (const jn of existingJobNumbers) {
    if (typeof jn === "string" && jn.startsWith(prefix)) {
      const parts = jn.split("-");
      const seq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${maxSeq + 1}`;
}

// GET /api/v1/job-orders - Query Job Orders
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  const { searchParams } = req.nextUrl;
  const statusFilter = searchParams.get("status");
  const typeFilter = searchParams.get("type"); // Order, Quote, Rental
  const customer = (searchParams.get("customer") || "").trim().toLowerCase();
  const limitCount = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);

  try {
    const q = query(
      collection(db, "job_orders"),
      where("businessId", "==", auth.businessId),
      firestoreLimit(limitCount)
    );
    const snap = await getDocs(q);

    let orders: JobOrder[] = [];
    snap.forEach((d) => {
      orders.push({ ...(d.data() as JobOrder), id: d.id });
    });

    if (statusFilter) {
      orders = orders.filter((o) => o.status === statusFilter);
    }
    if (typeFilter) {
      orders = orders.filter((o) => o.type === typeFilter);
    }
    if (customer) {
      orders = orders.filter((o) => (o.customerName || "").toLowerCase().includes(customer));
    }

    return NextResponse.json({
      success: true,
      businessId: auth.businessId,
      count: orders.length,
      jobOrders: orders,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("GET /api/v1/job-orders Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch job orders." },
      { status: 500 }
    );
  }
}

// POST /api/v1/job-orders - Create a new Job Order
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const customerName = (body.customerName || "").trim();

    if (!customerName) {
      return NextResponse.json(
        { success: false, error: "Missing required field: 'customerName'" },
        { status: 400 }
      );
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const formattedItems: JobOrderItem[] = rawItems.map((it: any, idx: number) => ({
      id: it.id || `item_${Date.now()}_${idx}`,
      description: (it.description || it.name || "Service / Part").trim(),
      quantity: Number(it.quantity) || 1,
      price: Number(it.price) || 0,
      partNumber: it.partNumber || "",
      remark: it.remark || "",
      workshopDoneQuantity: 0,
      deliveredQuantity: 0,
      onGroundQuantity: Number(it.quantity) || 1,
    }));

    // Find next sequential Job Order number
    const snapAll = await getDocs(
      query(collection(db, "job_orders"), where("businessId", "==", auth.businessId))
    );
    const existingNumbers = snapAll.docs.map((d) => (d.data() as JobOrder).jobOrderNumber || "");
    const jobOrderNumber = body.jobOrderNumber || generateJobOrderNumber(existingNumbers);

    const deadline = body.deadline || new Date(Date.now() + 7 * 86400000).toISOString();
    const type: "Order" | "Quote" | "Rental" = body.type || "Order";
    const status = body.status || "Not Started";

    const newJobPayload = {
      jobOrderNumber,
      customerName,
      type,
      status,
      deadline,
      created_at: new Date().toISOString(),
      generalRemark: body.generalRemark || "",
      items: formattedItems,
      businessId: auth.businessId,
      paymentStatus: body.paymentStatus || "Unpaid",
      vatPercentage: Number(body.vatPercentage) || 7.5,
      otherTaxes: body.otherTaxes || [],
    };

    const docRef = await addDoc(collection(db, "job_orders"), newJobPayload);

    return NextResponse.json({
      success: true,
      message: `Job Order #${jobOrderNumber} created successfully for ${customerName}.`,
      jobOrder: { id: docRef.id, ...newJobPayload },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("POST /api/v1/job-orders Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create job order." },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/job-orders - Update status or remarks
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
        { success: false, error: "Missing Job Order 'id'." },
        { status: 400 }
      );
    }

    const docRef = doc(db, "job_orders", id);
    const snap = await getDoc(docRef);

    if (!snap.exists()) {
      return NextResponse.json(
        { success: false, error: `Job Order with ID "${id}" does not exist.` },
        { status: 404 }
      );
    }

    const currentOrder = snap.data() as JobOrder;
    const updates: Record<string, any> = {
      updatedAt: new Date().toISOString(),
    };

    if (body.status) updates.status = body.status;
    if (body.paymentStatus) updates.paymentStatus = body.paymentStatus;
    if (body.generalRemark !== undefined) updates.generalRemark = body.generalRemark;
    if (body.deadline) updates.deadline = body.deadline;

    await updateDoc(docRef, updates);

    return NextResponse.json({
      success: true,
      message: `Job Order #${currentOrder.jobOrderNumber || id} updated successfully.`,
      jobOrder: { ...currentOrder, ...updates, id },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("PATCH /api/v1/job-orders Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update job order." },
      { status: 500 }
    );
  }
}
