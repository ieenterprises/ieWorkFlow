import { db } from "@/lib/firebase";
import { doc, writeBatch } from "firebase/firestore";
import { JobOrder, JobOrderItem, Request, RequestItem, User } from "@/lib/types";

/**
 * Checks whether a user has administrative privileges for merging/unmerging operations.
 */
export function isUserAdmin(user: Partial<User> | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const dept = (user.department || "").toLowerCase();
  return (
    dept === "administrator" ||
    dept === "accountant" ||
    dept === "owner" ||
    dept.includes("admin") ||
    dept.includes("account") ||
    dept.includes("owner")
  );
}

/**
 * Checks whether a user has financial visibility permissions across the application.
 * Evaluates the role's canViewAmounts toggle and CAN_VIEW_AMOUNTS permission.
 */
export function canUserViewFinancials(user: Partial<User> | null | undefined, role?: any | null): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (user.temp_access_given) return true;
  if (user.department === "Owner") return true;

  // 1. Explicit canViewAmounts flag on user
  if ((user as any).canViewAmounts !== undefined) {
    return Boolean((user as any).canViewAmounts);
  }

  // 2. Explicit canViewAmounts flag on role
  if (role?.canViewAmounts !== undefined) {
    return Boolean(role.canViewAmounts);
  }

  // 3. Permissions array check
  const userPerms = (user.permissions as string[]) || [];
  if (userPerms.includes("CAN_VIEW_AMOUNTS") || userPerms.includes("VIEW_AMOUNTS")) {
    return true;
  }
  const rolePerms = (role?.permissions as string[]) || [];
  if (rolePerms.includes("CAN_VIEW_AMOUNTS") || rolePerms.includes("VIEW_AMOUNTS")) {
    return true;
  }

  // 4. Explicit check for restricted roles
  const dept = (user.department || role?.name || "").trim().toLowerCase();
  if (
    dept === "staff" ||
    dept === "storekeeper" ||
    dept === "workshop manager" ||
    dept.includes("workshop") ||
    dept === "waitress" ||
    dept === "bar man"
  ) {
    return false;
  }

  // 5. Default fallback based on department name
  return (
    dept === "administrator" ||
    dept === "owner" ||
    dept === "accountant" ||
    dept === "cashier" ||
    dept.includes("admin") ||
    dept.includes("owner") ||
    dept.includes("account") ||
    dept.includes("finance")
  );
}

/**
 * Unmerges a consolidated Job Order back into its original separate Job Orders.
 * Restores original documents in Firestore atomically via writeBatch.
 */
export async function executeUnmergeJobOrder(
  mergedJob: JobOrder,
  businessId: string
): Promise<JobOrder[]> {
  if (!mergedJob.mergedFromJobOrders || mergedJob.mergedFromJobOrders.length < 2) {
    throw new Error("No original job orders history found to unmerge.");
  }

  const batch = writeBatch(db);
  const restoredJobs: JobOrder[] = [];

  for (const orig of mergedJob.mergedFromJobOrders) {
    const origItems: JobOrderItem[] =
      (orig as any).items && Array.isArray((orig as any).items) && (orig as any).items.length > 0
        ? (orig as any).items
        : [
            {
              id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              serialNumber: "1",
              description: orig.description || `Service for Job #${orig.jobOrderNumber}`,
              quantity: 1,
              price: Number(orig.finalCost) || 0,
              remark: "Restored from merge",
            },
          ];

    const restoredJob: JobOrder = {
      id: orig.id,
      jobOrderNumber: orig.jobOrderNumber || `JO-${orig.id.slice(0, 8)}`,
      customerId: (orig as any).customerId || mergedJob.customerId || "",
      customerName: orig.customerName || mergedJob.customerName || "Customer",
      customerAddress:
        (orig as any).customerAddress !== undefined
          ? (orig as any).customerAddress
          : mergedJob.customerAddress,
      contactPerson:
        (orig as any).contactPerson !== undefined
          ? (orig as any).contactPerson
          : mergedJob.contactPerson,
      poNumber:
        (orig as any).poNumber !== undefined
          ? (orig as any).poNumber
          : mergedJob.poNumber,
      type: (orig as any).type || mergedJob.type || "Order",
      status: (orig as any).status || "Completed",
      paymentStatus: (orig as any).paymentStatus || mergedJob.paymentStatus || "Unpaid",
      payments: (orig as any).payments || [],
      items: origItems,
      finalCost:
        typeof orig.finalCost === "number"
          ? orig.finalCost
          : mergedJob.finalCost || 0,
      businessId: (orig as any).businessId || mergedJob.businessId || businessId,
      date: orig.date || mergedJob.date || new Date().toISOString(),
      deadline: (orig as any).deadline || mergedJob.deadline,
      description: orig.description || `Original Job #${orig.jobOrderNumber}`,
      generalRemark: (orig as any).generalRemark || "",
      requestDocuments: (orig as any).requestDocuments || [],
      isDeskItem:
        (orig as any).isDeskItem !== undefined
          ? (orig as any).isDeskItem
          : mergedJob.isDeskItem,
      deskOrigin: (orig as any).deskOrigin || mergedJob.deskOrigin,
      isTreated: true,
      isMerged: false,
    };

    const sanitized: Record<string, any> = {};
    for (const [k, v] of Object.entries(restoredJob)) {
      if (v !== undefined) sanitized[k] = v;
    }
    delete sanitized.mergedFromJobOrders;
    sanitized.isMerged = false;

    batch.set(doc(db, "job_orders", orig.id), sanitized);
    restoredJobs.push(restoredJob);
  }

  // If the target job order had a distinct ID from all restored originals, remove the container doc
  if (!mergedJob.mergedFromJobOrders.some((o) => o.id === mergedJob.id)) {
    batch.delete(doc(db, "job_orders", mergedJob.id));
  }

  await batch.commit();
  return restoredJobs;
}

/**
 * Unmerges a consolidated Request back into its original separate Requests.
 * Restores original documents in Firestore atomically via writeBatch.
 */
export async function executeUnmergeRequest(
  mergedRequest: Request,
  businessId: string
): Promise<Request[]> {
  if (!mergedRequest.mergedFromRequests || mergedRequest.mergedFromRequests.length < 2) {
    throw new Error("No original requests history found to unmerge.");
  }

  const batch = writeBatch(db);
  const restoredRequests: Request[] = [];

  for (const orig of mergedRequest.mergedFromRequests) {
    const origItems: RequestItem[] =
      (orig as any).items && Array.isArray((orig as any).items) && (orig as any).items.length > 0
        ? (orig as any).items
        : [
            {
              id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              name: orig.description || "Restored Request Item",
              quantity: 1,
              price: Number(orig.totalCost) || 0,
              inventoryItemId: null,
            },
          ];

    const restoredRequest: Request = {
      id: orig.id,
      purchaseOrderNumber:
        orig.purchaseOrderNumber || (orig as any).poNumber || `PO-${orig.id.slice(0, 8)}`,
      vendorName: orig.vendorName || mergedRequest.vendorName || "Various",
      vendorAddress:
        (orig as any).vendorAddress !== undefined
          ? (orig as any).vendorAddress
          : mergedRequest.vendorAddress,
      vendorId: (orig as any).vendorId || mergedRequest.vendorId,
      date: orig.date || mergedRequest.date || new Date().toISOString(),
      description: orig.description || `Original Request #${orig.purchaseOrderNumber || orig.id.slice(0, 8)}`,
      items: origItems,
      totalCost:
        typeof orig.totalCost === "number"
          ? orig.totalCost
          : mergedRequest.totalCost || 0,
      status: (orig as any).status || mergedRequest.status || "Approved",
      paymentStatus:
        (orig as any).paymentStatus || mergedRequest.paymentStatus || "Fully Paid",
      payments: (orig as any).payments || mergedRequest.payments || [],
      requestDocuments: (orig as any).requestDocuments || [],
      businessId: (orig as any).businessId || mergedRequest.businessId || businessId,
      requestedById: (orig as any).requestedById || mergedRequest.requestedById || "",
      createdBy: (orig as any).createdBy || mergedRequest.createdBy,
      requestAssociation:
        (orig as any).requestAssociation ||
        mergedRequest.requestAssociation ||
        "GENERAL_EXPENSE",
      isDeskItem:
        (orig as any).isDeskItem !== undefined
          ? (orig as any).isDeskItem
          : mergedRequest.isDeskItem,
      deskOrigin: (orig as any).deskOrigin || mergedRequest.deskOrigin,
      isTreated: true,
      isMerged: false,
    };

    const sanitized: Record<string, any> = {};
    for (const [k, v] of Object.entries(restoredRequest)) {
      if (v !== undefined) sanitized[k] = v;
    }
    delete sanitized.mergedFromRequests;
    sanitized.isMerged = false;

    batch.set(doc(db, "requests", orig.id), sanitized);
    restoredRequests.push(restoredRequest);
  }

  // If merged container request had a distinct ID, remove it
  if (!mergedRequest.mergedFromRequests.some((o) => o.id === mergedRequest.id)) {
    batch.delete(doc(db, "requests", mergedRequest.id));
  }

  await batch.commit();
  return restoredRequests;
}
