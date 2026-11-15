import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, unauthorizedResponse } from "@/lib/api-auth";
import { db } from "@/lib/firebase";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  setDoc,
  deleteDoc, 
  writeBatch,
  query, 
  where 
} from "firebase/firestore";
import type { Request, InventoryItem, RequestItem } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated || !auth.businessId) {
    return unauthorizedResponse(auth.error || "Unauthorized", auth.status);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = (body.action || "stock_in").toLowerCase(); // 'stock_in' | 'stock_out'
    const requestId = body.requestId || body.id;

    if (!requestId) {
      return NextResponse.json(
        { success: false, error: "Missing required parameter: 'requestId'" },
        { status: 400 }
      );
    }

    let reqDocId = requestId;
    let reqSnap = await getDoc(doc(db, "requests", reqDocId));

    if (!reqSnap.exists()) {
      // Fallback: search by purchaseOrderNumber
      const poQuery = query(
        collection(db, "requests"),
        where("businessId", "==", auth.businessId),
        where("purchaseOrderNumber", "==", requestId)
      );
      const poSnap = await getDocs(poQuery);
      if (!poSnap.empty) {
        reqDocId = poSnap.docs[0].id;
        reqSnap = poSnap.docs[0];
      }
    }

    if (!reqSnap.exists()) {
      return NextResponse.json(
        { success: false, error: `Request with ID or PO Number "${requestId}" not found.` },
        { status: 404 }
      );
    }

    const reqRef = doc(db, "requests", reqDocId);
    const requestData = reqSnap.data() as Request;
    const recipientName = body.recipientName || "Staff Member";
    const batch = writeBatch(db);

    if (action === "stock_in") {
      // -------------------------------------------------------------
      // ACTION: STOCK IN TO WAREHOUSE INVENTORY
      // -------------------------------------------------------------
      const itemsToStock: RequestItem[] = body.items && body.items.length > 0 
        ? body.items 
        : (requestData.items || []);

      const movingItemIds = new Set(itemsToStock.map((it) => it.id));
      const excludedItems = (requestData.items || []).filter((it) => !movingItemIds.has(it.id));

      // 1. Add received items into warehouse inventory
      for (const item of itemsToStock) {
        const qtyToAdd = Number(item.quantity) || 0;
        if (qtyToAdd <= 0) continue;

        let targetInvId = item.inventoryItemId || null;
        let existingSnap: any = null;

        if (targetInvId) {
          const snap = await getDoc(doc(db, "inventory", targetInvId));
          if (snap.exists()) existingSnap = snap;
        }

        if (!existingSnap && item.name) {
          const q = query(
            collection(db, "inventory"),
            where("businessId", "==", auth.businessId),
            where("name", "==", item.name.trim())
          );
          const qSnap = await getDocs(q);
          if (!qSnap.empty) {
            existingSnap = qSnap.docs[0];
            targetInvId = existingSnap.id;
          }
        }

        if (existingSnap && targetInvId) {
          const curQty = Number(existingSnap.data().quantity) || 0;
          batch.update(doc(db, "inventory", targetInvId), {
            quantity: curQty + qtyToAdd,
            price: Number(item.price) > 0 ? Number(item.price) : (existingSnap.data().price || 0),
            lastStockAdjustmentAt: new Date().toISOString(),
            lastStockAdjustmentReason: `Stock-In via API from PO #${requestData.purchaseOrderNumber || requestId}`,
          });
        } else {
          const newRef = doc(collection(db, "inventory"));
          batch.set(newRef, {
            id: newRef.id,
            name: item.name.trim(),
            quantity: qtyToAdd,
            price: item.price || 0,
            inventoryCategoryId: "uncategorized",
            businessId: auth.businessId,
            createdAt: new Date().toISOString(),
            lastStockAdjustmentReason: `Stock-In via API from PO #${requestData.purchaseOrderNumber || requestId}`,
          });
        }
      }

      // 2. Clean up any excluded items (not received on ground) from Out of Stock table
      for (const exc of excludedItems) {
        if (exc.inventoryItemId) {
          try {
            const snap = await getDoc(doc(db, "inventory", exc.inventoryItemId));
            if (snap.exists() && Number(snap.data().quantity) <= 0) {
              batch.delete(doc(db, "inventory", exc.inventoryItemId));
            }
          } catch (_) {}
        }
      }

      // 3. Update Request status to Completed and record audit notes
      let finalDescription = requestData.description || "";
      if (excludedItems.length > 0) {
        const note = `\n[Stock In Discrepancy ${new Date().toLocaleDateString()}]: Excluded from inventory intake (not received on ground): ${excludedItems.map((e) => `${e.name} (Qty: ${e.quantity})`).join(", ")}.`;
        finalDescription = (finalDescription + note).trim();
      }

      batch.update(reqRef, {
        status: "Completed",
        isMovedToInventory: true,
        receivedByName: recipientName,
        receivedDate: new Date().toISOString(),
        isReceived: true,
        description: finalDescription,
      });

      await batch.commit();

      return NextResponse.json({
        success: true,
        message: `Successfully stocked in ${itemsToStock.length} item(s) to warehouse inventory.`,
        requestId,
        stockedCount: itemsToStock.length,
        excludedCount: excludedItems.length,
        timestamp: new Date().toISOString(),
      });

    } else if (action === "stock_out") {
      // -------------------------------------------------------------
      // ACTION: STORE ISSUANCE / STOCK OUT
      // -------------------------------------------------------------
      const itemsToIssue: RequestItem[] = body.items && body.items.length > 0 
        ? body.items 
        : (requestData.items || []);

      for (const item of itemsToIssue) {
        const issueQty = Number(item.utilizedQuantity ?? item.quantity) || 0;
        if (issueQty <= 0) continue;

        let targetInvId = item.inventoryItemId || null;
        if (!targetInvId && item.name) {
          const q = query(
            collection(db, "inventory"),
            where("businessId", "==", auth.businessId),
            where("name", "==", item.name.trim())
          );
          const qSnap = await getDocs(q);
          if (!qSnap.empty) targetInvId = qSnap.docs[0].id;
        }

        if (targetInvId) {
          const snap = await getDoc(doc(db, "inventory", targetInvId));
          if (snap.exists()) {
            const curQty = Number(snap.data().quantity) || 0;
            batch.update(doc(db, "inventory", targetInvId), {
              quantity: curQty - issueQty,
              lastStockAdjustmentAt: new Date().toISOString(),
              lastStockAdjustmentReason: `Store Issuance via API for PO #${requestData.purchaseOrderNumber || requestId}`,
            });
          }
        }
      }

      batch.update(reqRef, {
        status: "Completed",
        isMovedFromStock: true,
        receivedByName: recipientName,
        receivedDate: new Date().toISOString(),
        isReceived: true,
      });

      await batch.commit();

      return NextResponse.json({
        success: true,
        message: `Successfully issued ${itemsToIssue.length} item(s) from warehouse stock to ${recipientName}.`,
        requestId,
        timestamp: new Date().toISOString(),
      });
    } else {
      return NextResponse.json(
        { success: false, error: `Invalid action: "${action}". Supported: 'stock_in' or 'stock_out'` },
        { status: 400 }
      );
    }
  } catch (error: any) {
    console.error("POST /api/v1/stock-movement Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process stock movement." },
      { status: 500 }
    );
  }
}
