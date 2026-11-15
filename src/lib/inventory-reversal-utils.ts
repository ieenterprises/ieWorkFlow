import { db } from "@/lib/firebase";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  updateDoc, 
  setDoc,
  deleteDoc
} from "firebase/firestore";
import type { Request, InventoryItem, RequestItem } from "@/lib/types";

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

  // If request had not actually moved inventory (e.g. pending/draft), nothing to revert physically.
  const businessId = options?.businessId || request.businessId || "";
  const catalog = options?.inventoryCatalog || [];
  const adjustments: InventoryAdjustmentRecord[] = [];

  // HOWEVER, if a pending "FOR_STOCK" or "FROM_STOCK" request is being deleted, any unstocked 0-quantity
  // placeholder items created for it in the Out of Stock table should be safely cleaned up!
  if (!wasIssued && !wasStockedIn) {
    if ((isForStock || isFromStock) && action === "DELETE") {
      for (const item of items) {
        let targetId = item.inventoryItemId;
        if (!targetId && item.name) {
          const match = catalog.find((c) => (c.name || "").trim().toLowerCase() === (item.name || "").trim().toLowerCase());
          if (match?.id) targetId = match.id;
        }
        if (targetId) {
          try {
            const snap = await getDoc(doc(db, "inventory", targetId));
            if (snap.exists() && Number(snap.data().quantity) <= 0) {
              await deleteDoc(doc(db, "inventory", targetId));
              adjustments.push({
                inventoryId: targetId,
                itemName: item.name || snap.data().name || "Item",
                deltaQty: 0,
                newQty: 0,
              });
            }
          } catch (_) {}
        }
      }
    }
    return {
      success: true,
      affected: adjustments.length > 0,
      reason: adjustments.length > 0 ? "Cleaned up unstocked 0-quantity placeholders from Out of Stock table" : "Request had not altered physical inventory stock",
      adjustments,
    };
  }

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

export interface SyncRequestItemsOptions {
  originalReq?: Partial<Request> | null;
  updatedItems: RequestItem[];
  requestAssociation?: string;
  businessId: string;
  inventoryCatalog?: InventoryItem[];
  defaultCategoryId?: string;
}

/**
 * Synchronizes request items with the Inventory / Out of Stock table when a "For Stock" or "From Stock" request is edited or saved.
 * 
 * 1. If an item was removed from the request on edit:
 *    - If that item exists in inventory with quantity <= 0 (unstocked placeholder or deficit), it is automatically deleted from inventory, removing it from the Out of Stock table!
 * 2. If a new item was added on edit:
 *    - If it does not exist in inventory, an unstocked (0 quantity) placeholder is created so it is tracked in the Out of Stock table, and its ID is linked.
 * 3. If an item was renamed or price modified:
 *    - If the linked item has quantity <= 0, its name and price in inventory are updated to keep both in sync.
 */
export async function syncRequestItemsWithInventory(
  options: SyncRequestItemsOptions
): Promise<{
  updatedItems: RequestItem[];
  removedInventoryIds: string[];
  createdInventoryIds: string[];
}> {
  const { originalReq, requestAssociation, businessId, defaultCategoryId } = options;
  const newItems: RequestItem[] = options.updatedItems.map((it) => ({ ...it }));
  const removedInventoryIds: string[] = [];
  const createdInventoryIds: string[] = [];

  const isForStock =
    requestAssociation === "FOR_STOCK" ||
    originalReq?.requestAssociation === "FOR_STOCK" ||
    Boolean(originalReq?.isPurchaseForStock);

  const isFromStock =
    requestAssociation === "FROM_STOCK" ||
    originalReq?.requestAssociation === "FROM_STOCK" ||
    Boolean(originalReq?.isStockRequisition) ||
    originalReq?.jobOrderId === "From Stock";

  // Only run synchronization for store-related requests
  if (!isForStock && !isFromStock) {
    return { updatedItems: newItems, removedInventoryIds, createdInventoryIds };
  }

  const oldItems = originalReq?.items || [];
  const catalog = options.inventoryCatalog || [];

  // 1. Detect Removed Items: Present in oldItems but NOT in newItems
  for (const oldItem of oldItems) {
    const cleanOldName = (oldItem.name || "").trim().toLowerCase();
    const stillPresent = newItems.some((n) => {
      if (oldItem.inventoryItemId && n.inventoryItemId === oldItem.inventoryItemId) return true;
      const cleanNewName = (n.name || "").trim().toLowerCase();
      return Boolean(cleanNewName && cleanNewName === cleanOldName);
    });

    if (!stillPresent) {
      let targetInvId = oldItem.inventoryItemId || null;
      let existingInvData: any = null;

      if (targetInvId) {
        try {
          const snap = await getDoc(doc(db, "inventory", targetInvId));
          if (snap.exists()) {
            existingInvData = snap.data();
          } else {
            targetInvId = null;
          }
        } catch (_) {
          targetInvId = null;
        }
      }

      if (!existingInvData && cleanOldName) {
        const catMatch = catalog.find((c) => (c.name || "").trim().toLowerCase() === cleanOldName);
        if (catMatch?.id) {
          targetInvId = catMatch.id;
          try {
            const snap = await getDoc(doc(db, "inventory", targetInvId));
            if (snap.exists()) existingInvData = snap.data();
          } catch (_) {}
        }
      }

      if (!existingInvData && cleanOldName && businessId) {
        try {
          const q = query(
            collection(db, "inventory"),
            where("businessId", "==", businessId),
            where("name", "==", (oldItem.name || "").trim())
          );
          const qSnap = await getDocs(q);
          if (!qSnap.empty) {
            targetInvId = qSnap.docs[0].id;
            existingInvData = qSnap.docs[0].data();
          }
        } catch (_) {}
      }

      // If the item exists and its stock is <= 0 (unstocked placeholder or deficit), delete it from inventory!
      if (targetInvId && existingInvData && Number(existingInvData.quantity) <= 0) {
        try {
          await deleteDoc(doc(db, "inventory", targetInvId));
          removedInventoryIds.push(targetInvId);
        } catch (err) {
          console.error(`Failed to delete removed 0-stock inventory item (${targetInvId}):`, err);
        }
      }
    }
  }

  // 2. Detect New Items or Modified Items in newItems
  for (let i = 0; i < newItems.length; i++) {
    const item = newItems[i];
    const cleanName = (item.name || "").trim();
    if (!cleanName) continue;

    let targetInvId = item.inventoryItemId || null;
    let existingInvData: any = null;

    if (targetInvId) {
      try {
        const snap = await getDoc(doc(db, "inventory", targetInvId));
        if (snap.exists()) {
          existingInvData = snap.data();
        } else {
          targetInvId = null;
        }
      } catch (_) {
        targetInvId = null;
      }
    }

    if (!targetInvId && cleanName) {
      const catMatch = catalog.find((c) => (c.name || "").trim().toLowerCase() === cleanName.toLowerCase());
      if (catMatch?.id) {
        targetInvId = catMatch.id;
        try {
          const snap = await getDoc(doc(db, "inventory", targetInvId));
          if (snap.exists()) {
            existingInvData = snap.data();
            newItems[i] = { ...item, inventoryItemId: targetInvId };
          }
        } catch (_) {}
      }
    }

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
          existingInvData = qSnap.docs[0].data();
          newItems[i] = { ...item, inventoryItemId: targetInvId };
        }
      } catch (_) {}
    }

    // If item does not exist in inventory, create 0-stock placeholder
    if (!targetInvId && businessId) {
      try {
        const newRef = doc(collection(db, "inventory"));
        const initialQty = 0;
        await setDoc(newRef, {
          id: newRef.id,
          name: cleanName,
          quantity: initialQty,
          price: item.price || 0,
          inventoryCategoryId: defaultCategoryId || "uncategorized",
          businessId,
          createdAt: new Date().toISOString(),
          isNonCurrentAsset: false,
          imageUrl: null,
          invoicePath: null,
          lastStockAdjustmentReason: `Auto-registered awaiting intake for Request #${originalReq?.purchaseOrderNumber || originalReq?.id || "PO"}`,
        });
        targetInvId = newRef.id;
        newItems[i] = { ...item, inventoryItemId: targetInvId };
        createdInventoryIds.push(targetInvId);
      } catch (err) {
        console.error("Failed to auto-create inventory placeholder for item:", err);
      }
    } else if (targetInvId && existingInvData && Number(existingInvData.quantity) <= 0) {
      // 3. Detect Renamed or Price Changed item (where stock is <= 0)
      if (existingInvData.name !== cleanName || (item.price !== undefined && existingInvData.price !== item.price)) {
        try {
          await updateDoc(doc(db, "inventory", targetInvId), {
            name: cleanName,
            price: item.price !== undefined ? item.price : existingInvData.price,
            lastStockAdjustmentAt: new Date().toISOString(),
          });
        } catch (_) {}
      }
    }
  }

  return { updatedItems: newItems, removedInventoryIds, createdInventoryIds };
}
