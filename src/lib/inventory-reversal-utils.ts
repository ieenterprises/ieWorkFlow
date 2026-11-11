import { db } from "@/lib/firebase";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  updateDoc, 
  setDoc 
} from "firebase/firestore";
import type { Request, InventoryItem } from "@/lib/types";

export interface InventoryAdjustmentRecord {
  inventoryId: string;
  itemName: string;
  deltaQty: number;
  newQty: number;
}

export interface ReversalResult {
  success: boolean;
  affected: boolean;
  reason?: string;
  adjustments: InventoryAdjustmentRecord[];
}

/**
 * Automatically calculates and applies inventory adjustments when a request is deleted or restored.
 * 
 * 1. "FROM_STOCK" (Store Issue):
 *    - On DELETE: Adds back the issued items into warehouse inventory (restores deducted stock).
 *    - On RESTORE: Re-deducts the issued items from warehouse inventory (re-applies the issuance).
 * 
 * 2. "FOR_STOCK" (Store Restock / Stock-In):
 *    - On DELETE: Subtracts the stocked-in items from warehouse inventory (rolls back intake).
 *    - On RESTORE: Adds back the stocked-in items into warehouse inventory (re-applies intake).
 * 
 * @param request The Request document being deleted or restored.
 * @param action 'DELETE' (undo impact) or 'RESTORE' (re-apply impact).
 * @param options Context options including in-memory inventory catalog and businessId.
 */
export async function revertRequestInventoryImpact(
  request: Partial<Request> | null | undefined,
  action: "DELETE" | "RESTORE",
  options?: {
    inventoryCatalog?: InventoryItem[];
    businessId?: string;
  }
): Promise<ReversalResult> {
  if (!request) {
    return { success: true, affected: false, reason: "No request provided", adjustments: [] };
  }

  const items = request.items || [];
  if (!items || items.length === 0) {
    return { success: true, affected: false, reason: "No items in request", adjustments: [] };
  }

  // 1. Detect Request Types
  const isFromStock =
    request.requestAssociation === "FROM_STOCK" ||
    Boolean(request.isStockRequisition) ||
    Boolean(request.isMovedFromStock) ||
    request.jobOrderId === "From Stock";

  const wasIssued =
    Boolean(request.isMovedFromStock) ||
    (isFromStock && (request.status === "Completed" || (request.status as string) === "Issued"));

  const isForStock =
    request.requestAssociation === "FOR_STOCK" ||
    Boolean(request.isPurchaseForStock) ||
    Boolean(request.isMovedToInventory);

  const wasStockedIn = Boolean(request.isMovedToInventory);

  // If request had not actually moved inventory (e.g. pending/draft), nothing to revert
  if (!wasIssued && !wasStockedIn) {
    return {
      success: true,
      affected: false,
      reason: "Request had not altered physical inventory stock",
      adjustments: [],
    };
  }

  const businessId = options?.businessId || request.businessId || "";
  const catalog = options?.inventoryCatalog || [];
  const adjustments: InventoryAdjustmentRecord[] = [];

  try {
    for (const item of items) {
      const cleanName = (item.name || "").trim();
      if (!cleanName && !item.inventoryItemId) continue;

      let delta = 0;

      if (wasIssued) {
        // Net quantity that was taken out of stock
        const grossQty = Number(item.utilizedQuantity ?? item.quantity) || 0;
        const returnedQty = Number(item.returnedQuantity) || 0;
        const netIssued = Math.max(0, grossQty - returnedQty);

        if (netIssued <= 0) continue;

        // On DELETE: Add back to inventory. On RESTORE: Deduct from inventory.
        delta = action === "DELETE" ? netIssued : -netIssued;
      } else if (wasStockedIn) {
        // Quantity that was added into inventory
        const stockedQty = Number(item.quantity) || 0;
        if (stockedQty <= 0) continue;

        // On DELETE: Deduct from inventory. On RESTORE: Add back to inventory.
        delta = action === "DELETE" ? -stockedQty : stockedQty;
      }

      if (delta === 0) continue;

      // Locate Inventory Document
      let targetInvId = item.inventoryItemId || null;
      let existingSnapData: any = null;

      // 1. Try finding by inventoryItemId
      if (targetInvId) {
        try {
          const snap = await getDoc(doc(db, "inventory", targetInvId));
          if (snap.exists()) {
            existingSnapData = snap.data();
          } else {
            targetInvId = null;
          }
        } catch {
          targetInvId = null;
        }
      }

      // 2. Fallback: match by catalog name or query Firestore by name
      if (!targetInvId && cleanName) {
        const catalogMatch = catalog.find(
          (c) => (c.name || "").trim().toLowerCase() === cleanName.toLowerCase()
        );
        if (catalogMatch?.id) {
          targetInvId = catalogMatch.id;
          try {
            const snap = await getDoc(doc(db, "inventory", targetInvId));
            if (snap.exists()) {
              existingSnapData = snap.data();
            }
          } catch {}
        }
      }

      // 3. Fallback: query Firestore directly if still not found
      if (!targetInvId && cleanName && businessId) {
        try {
          const q = query(
            collection(db, "inventory"),
            where("businessId", "==", businessId),
            where("name", "==", cleanName)
          );
          const qSnap = await getDocs(q);
          if (!qSnap.empty) {
            targetInvId = qSnap.docs[0].id;
            existingSnapData = qSnap.docs[0].data();
          }
        } catch {}
      }

      // Apply the adjustment to Firestore
      if (targetInvId && existingSnapData) {
        const currentQty = Number(existingSnapData.quantity) || 0;
        const newQty = Math.max(0, currentQty + delta);

        const updatePayload: Record<string, any> = {
          quantity: newQty,
          lastStockAdjustmentAt: new Date().toISOString(),
          lastStockAdjustmentReason:
            action === "DELETE"
              ? `Reversed upon deletion of Request #${request.purchaseOrderNumber || request.id}`
              : `Re-applied upon restoration of Request #${request.purchaseOrderNumber || request.id}`,
        };

        // If tracking totalIssued and this was an issued item
        if (wasIssued && existingSnapData.totalIssued !== undefined) {
          const currentTotalIssued = Number(existingSnapData.totalIssued) || 0;
          updatePayload.totalIssued = Math.max(0, currentTotalIssued - delta);
        }

        await updateDoc(doc(db, "inventory", targetInvId), updatePayload);

        adjustments.push({
          inventoryId: targetInvId,
          itemName: cleanName || existingSnapData.name || "Item",
          deltaQty: delta,
          newQty,
        });
      } else if (action === "DELETE" && wasIssued && delta > 0 && businessId) {
        // Edge case: item was issued from stock but its inventory card was subsequently deleted.
        // Recreate it so the returned stock is never lost to the warehouse!
        const newRef = doc(collection(db, "inventory"));
        const newQty = delta;
        await setDoc(newRef, {
          id: newRef.id,
          name: cleanName || "Restored Stock Item",
          quantity: newQty,
          price: item.price || 0,
          inventoryCategoryId: "uncategorized",
          businessId,
          createdAt: new Date().toISOString(),
          lastStockAdjustmentReason: `Auto-recreated on deletion of Store Issuance #${request.purchaseOrderNumber || request.id}`,
        });

        adjustments.push({
          inventoryId: newRef.id,
          itemName: cleanName || "Restored Stock Item",
          deltaQty: delta,
          newQty,
        });
      }
    }

    return {
      success: true,
      affected: adjustments.length > 0,
      adjustments,
    };
  } catch (error: any) {
    console.error("Error in revertRequestInventoryImpact:", error);
    return {
      success: false,
      affected: false,
      reason: error.message || "Failed to revert inventory impact",
      adjustments,
    };
  }
}
