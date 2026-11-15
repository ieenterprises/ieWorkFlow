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
import type { InventoryItem } from "@/lib/types";

export const dynamic = "force-dynamic";

// GET /api/v1/inventory - Query Store Inventory
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  const { searchParams } = req.nextUrl;
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const outOfStockOnly = searchParams.get("outOfStock") === "true";
  const inStockOnly = searchParams.get("inStock") === "true";
  const isFixedAssetParam = searchParams.get("isFixedAsset");
  const limitCount = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);

  try {
    const q = query(
      collection(db, "inventory"),
      where("businessId", "==", auth.businessId),
      firestoreLimit(limitCount)
    );
    const snap = await getDocs(q);

    let items: (InventoryItem & { isOutOfStock: boolean })[] = [];
    snap.forEach((d) => {
      const data = d.data() as InventoryItem;
      const qty = Number(data.quantity) || 0;
      items.push({
        ...data,
        id: d.id,
        quantity: qty,
        isOutOfStock: qty <= 0,
      });
    });

    // Client-side filtering
    if (search) {
      items = items.filter((i) => (i.name || "").toLowerCase().includes(search));
    }
    if (outOfStockOnly) {
      items = items.filter((i) => i.quantity <= 0);
    } else if (inStockOnly) {
      items = items.filter((i) => i.quantity > 0);
    }
    if (isFixedAssetParam !== null) {
      const isFixed = isFixedAssetParam === "true";
      items = items.filter((i) => Boolean(i.isNonCurrentAsset) === isFixed);
    }

    const summary = {
      totalItems: items.length,
      inStockCount: items.filter((i) => i.quantity > 0).length,
      outOfStockCount: items.filter((i) => i.quantity <= 0).length,
    };

    return NextResponse.json({
      success: true,
      businessId: auth.businessId,
      summary,
      items,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("GET /api/v1/inventory Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch inventory items." },
      { status: 500 }
    );
  }
}

// POST /api/v1/inventory - Create a new Store Inventory item
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const name = (body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { success: false, error: "Missing required field: 'name'" },
        { status: 400 }
      );
    }

    const quantity = Number(body.quantity) || 0;
    const price = Number(body.price) || 0;
    const inventoryCategoryId = body.inventoryCategoryId || "uncategorized";
    const isNonCurrentAsset = Boolean(body.isNonCurrentAsset);

    const newInvPayload = {
      name,
      quantity,
      price,
      inventoryCategoryId,
      businessId: auth.businessId,
      createdAt: new Date().toISOString(),
      isNonCurrentAsset,
      imageUrl: body.imageUrl || null,
      invoicePath: body.invoicePath || null,
      lastStockAdjustmentAt: new Date().toISOString(),
      lastStockAdjustmentReason: body.reason || "Created via ieWorkFlow API",
    };

    const docRef = await addDoc(collection(db, "inventory"), newInvPayload);

    return NextResponse.json({
      success: true,
      message: `Inventory item "${name}" created successfully.`,
      item: { id: docRef.id, ...newInvPayload },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("POST /api/v1/inventory Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create inventory item." },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/inventory - Update or adjust stock quantity/price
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
        { success: false, error: "Missing inventory item 'id'." },
        { status: 400 }
      );
    }

    const docRef = doc(db, "inventory", id);
    const snap = await getDoc(docRef);

    if (!snap.exists()) {
      return NextResponse.json(
        { success: false, error: `Inventory item with ID "${id}" does not exist.` },
        { status: 404 }
      );
    }

    const currentData = snap.data() as InventoryItem;
    const currentQty = Number(currentData.quantity) || 0;

    let newQty = currentQty;
    if (body.quantity !== undefined) {
      newQty = Number(body.quantity);
    } else if (body.deltaQuantity !== undefined) {
      newQty = currentQty + Number(body.deltaQuantity);
    }

    const updates: Record<string, any> = {
      quantity: newQty,
      lastStockAdjustmentAt: new Date().toISOString(),
    };

    if (body.name && body.name.trim()) updates.name = body.name.trim();
    if (body.price !== undefined) updates.price = Number(body.price);
    if (body.inventoryCategoryId) updates.inventoryCategoryId = body.inventoryCategoryId;
    if (body.reason) updates.lastStockAdjustmentReason = body.reason;

    await updateDoc(docRef, updates);

    return NextResponse.json({
      success: true,
      message: `Inventory item "${currentData.name}" updated successfully.`,
      item: { ...currentData, ...updates, id },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("PATCH /api/v1/inventory Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update inventory item." },
      { status: 500 }
    );
  }
}
