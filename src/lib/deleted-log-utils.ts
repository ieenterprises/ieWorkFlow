import { db } from "@/lib/firebase";
import { collection, doc, getDoc, addDoc, setDoc, deleteDoc } from "firebase/firestore";
import type { User, Business, Request } from "@/lib/types";
import { revertRequestInventoryImpact } from "@/lib/inventory-reversal-utils";

export interface DeletedLogEntry {
  id: string;
  originalId: string;
  collectionName: string;
  itemType: string;
  title: string;
  description?: string;
  data: Record<string, any>;
  deletedAt: string;
  deletedByUserId?: string;
  deletedByUserName?: string;
  deletedByUserEmail?: string;
  businessId: string;
}

/**
 * Check if the given user is the Owner of the business or platform.
 * Only the Owner (or Super Admin) has access to the Deleted Log.
 */
export function isUserOwner(
  user: Partial<User> | null | undefined,
  businessProfile?: Partial<Business> | null
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const dept = (user.department || "").trim().toLowerCase();
  if (dept === "owner") return true;
  if (businessProfile?.owner_id && user.id && businessProfile.owner_id === user.id) return true;
  return false;
}

/**
 * Recursively remove undefined values so Firestore doesn't reject document writes.
 */
function sanitizeForFirestore(obj: any): any {
  if (obj === undefined) return null;
  if (obj === null || typeof obj !== "object") return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForFirestore);
  }
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = sanitizeForFirestore(value);
    }
  }
  return clean;
}

/**
 * Resolve friendly type name for different Firestore collections.
 */
function resolveItemType(collectionName: string, data: any): string {
  switch (collectionName) {
    case "job_orders":
      return "Job Order";
    case "requests":
      if (data?.type === "Asset") return "Asset Item";
      if (data?.isRequisition || data?.purchaseOrderNumber) return "Requisition / Purchase Order";
      return "Stock Request";
    case "inventory":
      return "Inventory Item";
    case "tasks":
      return "Task";
    case "customers":
      return "Customer / Client";
    case "suppliers":
      return "Supplier";
    case "contracts":
      return "Contract Document";
    case "daily_logs":
      return "Daily Dump / Log";
    case "general_journal_ledger":
      return "Journal Ledger Entry";
    case "complaints":
      return "Customer Complaint";
    case "reminders":
      return "Reminder";
    case "notes":
      return "Workshop Note";
    case "asset_reports":
      return "Asset Inspection Report";
    case "inventory_categories":
      return "Inventory Category";
    case "expense_categories":
      return "Expense Category";
    case "workshop_stages":
      return "Workshop Stage";
    case "operations_account":
      return "Operations Transaction";
    case "users":
      return "Team Member";
    case "departments":
      return "Role / Department";
    case "products":
      return "Product Catalog Item";
    default:
      return collectionName
        .replace(/_/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}

/**
 * Resolve a descriptive title for a deleted record.
 */
function resolveItemTitle(collectionName: string, data: any, id: string): string {
  if (!data) return `${collectionName} #${id}`;

  switch (collectionName) {
    case "job_orders":
      const joNum = data.jobOrderNumber || data.orderNumber;
      const joCust = data.customerName || data.clientName;
      return joNum
        ? `Job Order #${joNum}${joCust ? ` - ${joCust}` : ""}`
        : data.title || `Job Order #${id}`;
    case "requests":
      return data.title || data.purpose || data.purchaseOrderNumber || data.itemName || `Request #${id}`;
    case "inventory":
      return data.name
        ? `${data.name}${data.itemCode ? ` (${data.itemCode})` : ""}`
        : `Inventory Item #${id}`;
    case "tasks":
      return data.title || `Task #${id}`;
    case "customers":
      return data.name || data.companyName || `Customer #${id}`;
    case "suppliers":
      return data.name || data.companyName || `Supplier #${id}`;
    case "contracts":
      return data.title || `Contract #${id}`;
    case "daily_logs":
      return data.title || data.description || `Daily Log #${id}`;
    case "general_journal_ledger":
      return data.entryNumber
        ? `Entry #${data.entryNumber}${data.description ? ` - ${data.description}` : ""}`
        : data.description || `Journal Entry #${id}`;
    case "complaints":
      return data.customerName
        ? `Complaint by ${data.customerName}`
        : data.title || `Complaint #${id}`;
    case "reminders":
      return data.title || `Reminder #${id}`;
    case "notes":
      return data.title || data.content?.slice(0, 30) || `Note #${id}`;
    case "asset_reports":
      return data.title || data.assetName || `Asset Report #${id}`;
    case "users":
      return data.name || data.displayName || data.email || `User #${id}`;
    case "departments":
      return data.name || `Role #${id}`;
    default:
      return data.title || data.name || data.label || data.reference || `#${id}`;
  }
}

/**
 * Resolve descriptive subtitle or details for the deleted record.
 */
function resolveItemDescription(collectionName: string, data: any): string {
  if (!data) return "";
  switch (collectionName) {
    case "job_orders":
      return [
        data.selfDeletedReason,
        data.status ? `Status: ${data.status}` : "",
        data.serviceType,
        data.finalCost ? `Amount: ${data.currency || '₦'}${Number(data.finalCost).toLocaleString()}` : "",
        data.deliveryDate ? `Due: ${data.deliveryDate}` : ""
      ]
        .filter(Boolean)
        .join(" • ");
    case "requests":
      return [
        data.department,
        data.quantity ? `Qty: ${data.quantity}` : "",
        data.status ? `Status: ${data.status}` : "",
      ]
        .filter(Boolean)
        .join(" • ");
    case "inventory":
      return [
        data.category || data.inventoryCategoryName,
        data.quantity !== undefined ? `Stock: ${data.quantity} ${data.unit || ""}` : "",
      ]
        .filter(Boolean)
        .join(" • ");
    case "tasks":
      return [data.priority ? `Priority: ${data.priority}` : "", data.status ? `Status: ${data.status}` : ""]
        .filter(Boolean)
        .join(" • ");
    case "contracts":
      return [data.secondParty, data.contractType, data.status].filter(Boolean).join(" • ");
    case "daily_logs":
      return [data.category, data.date].filter(Boolean).join(" • ");
    case "general_journal_ledger":
      return [data.account, data.amount ? `Amount: ${data.amount}` : ""].filter(Boolean).join(" • ");
    default:
      return data.description || data.notes || data.details || "";
  }
}

/**
 * Archive a document into the 'deleted_logs' collection and delete it from its original collection.
 */
export async function archiveAndSoftDelete(params: {
  collectionName: string;
  id: string;
  docData?: any;
  user?: Partial<User> | null;
  businessId?: string;
}): Promise<boolean> {
  const { collectionName, id } = params;
  try {
    let rawData = params.docData;

    // If docData is not passed or empty, fetch the snapshot from Firestore before deleting
    if (!rawData) {
      try {
        const snap = await getDoc(doc(db, collectionName, id));
        if (snap.exists()) {
          rawData = snap.data();
        }
      } catch (e) {
        console.warn(`Could not pre-fetch document ${collectionName}/${id}:`, e);
      }
    }

    const businessId =
      params.businessId ||
      rawData?.businessId ||
      params.user?.businessId ||
      "";

    // Clean data payload for Firestore
    const cleanData = sanitizeForFirestore(rawData || { id });

    const itemType = resolveItemType(collectionName, cleanData);
    const title = resolveItemTitle(collectionName, cleanData, id);
    const description = resolveItemDescription(collectionName, cleanData);

    const logEntry = {
      originalId: id,
      collectionName,
      itemType,
      title,
      description,
      data: cleanData,
      deletedAt: new Date().toISOString(),
      deletedByUserId: params.user?.id || "unknown",
      deletedByUserName: params.user?.name || (params.user as any)?.displayName || "System User",
      deletedByUserEmail: params.user?.email || "",
      businessId,
    };

    // Save to deleted_logs collection
    await addDoc(collection(db, "deleted_logs"), logEntry);

    // Delete the original document
    await deleteDoc(doc(db, collectionName, id));
    return true;
  } catch (error) {
    console.error(`Error in archiveAndSoftDelete (${collectionName}/${id}):`, error);
    // If archiving somehow fails, still ensure delete happens or re-throw
    await deleteDoc(doc(db, collectionName, id));
    return false;
  }
}

/**
 * Restore a deleted record back to its original collection with its exact original ID and data.
 * All real-time listeners across connected pages (Job Orders, Workshop, Accountant Desk, Inventory, etc.)
 * will immediately update and show the restored record.
 */
export async function restoreDeletedItem(log: DeletedLogEntry): Promise<{ success: boolean; error?: string }> {
  try {
    if (!log.collectionName || !log.originalId) {
      throw new Error("Missing collection name or original document ID.");
    }

    const originalData = { ...log.data };
    // Ensure the ID is preserved
    originalData.id = log.originalId;

    // If restoring a Job Order that was auto-expired, reset creation timestamp to now to grant a fresh 5-day window
    if (log.collectionName === "job_orders" && (originalData.selfDeletedReason || originalData.status === "Not Started")) {
      const nowIso = new Date().toISOString();
      originalData.createdAt = nowIso;
      originalData.created_at = nowIso;
      delete originalData.selfDeletedReason;
    }

    // If restoring a Request, re-apply any inventory impact that was rolled back on deletion
    if (log.collectionName === "requests") {
      try {
        await revertRequestInventoryImpact(originalData as Request, "RESTORE", {
          businessId: log.businessId || originalData.businessId,
        });
      } catch (invErr) {
        console.warn("Could not re-apply inventory impact on request restore:", invErr);
      }
    }

    // Restore to original collection
    await setDoc(doc(db, log.collectionName, log.originalId), originalData, { merge: true });

    // Remove from deleted_logs
    await deleteDoc(doc(db, "deleted_logs", log.id));

    return { success: true };
  } catch (error: any) {
    console.error("Error restoring deleted item:", error);
    return { success: false, error: error.message || "Failed to restore item." };
  }
}

/**
 * Permanently delete a record from the Deleted Log (Recycle Bin purge).
 */
export async function purgeDeletedItem(logId: string): Promise<{ success: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, "deleted_logs", logId));
    return { success: true };
  } catch (error: any) {
    console.error("Error permanently deleting log:", error);
    return { success: false, error: error.message || "Failed to permanently remove record." };
  }
}
