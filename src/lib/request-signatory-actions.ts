import { collection, doc, getDoc, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { sanitizeFirestoreData } from "@/lib/utils";
import { hasActionPermission } from "@/lib/permissions";
import type { Department, InventoryCategory, InventoryItem, Request, RequestItem, User } from "@/lib/types";

export function canPerformSignatoryWorkflowAction(
  user?: User | null,
  departmentRole?: Department | null
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const normRole = ((user as any).role || departmentRole?.name || user.department || "").trim().toLowerCase();
  if (normRole === "admin" || normRole === "accountant" || normRole === "manager" || normRole === "super admin") {
    return true;
  }
  return (
    hasActionPermission(user, "APPROVE_REQUISITIONS", departmentRole) ||
    hasActionPermission(user, "MANAGE_STOCK_REQUESTS", departmentRole) ||
    hasActionPermission(user, "VIEW_FINANCIALS", departmentRole) ||
    hasActionPermission(user, "MANAGE_STOCK_MOVEMENT", departmentRole)
  );
}

export async function performRequestReviewAction(params: {
  request: Request;
  reviewerUser?: User | null;
  reviewerName: string;
  reviewNote?: string;
  actorUser?: User | null;
  role?: Department | null;
}): Promise<{ performed: boolean; updatedRequest: Request }> {
  const { request, reviewerUser, reviewerName, reviewNote, actorUser, role } = params;
  if (!request?.id || !canPerformSignatoryWorkflowAction(actorUser, role)) {
    return { performed: false, updatedRequest: request };
  }

  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const nextReviewerId = reviewerUser?.id || request.reviewedById || "";
  const label = `${reviewerName} (Reviewed)`;

  const lastApproval = existingApprovals[existingApprovals.length - 1];
  const isAlreadySameLatest =
    Boolean(lastApproval) &&
    (lastApproval.userName || "").toLowerCase().includes("(reviewed)") &&
    ((nextReviewerId && lastApproval.userId === nextReviewerId) ||
      (lastApproval.userName || "").toLowerCase().startsWith(reviewerName.trim().toLowerCase()));

  const nextApprovals = isAlreadySameLatest && request.status !== "Pending"
    ? existingApprovals
    : [
        ...existingApprovals,
        {
          userId: reviewerUser?.id || actorUser?.id || "",
          userName: label,
          date: nowIso,
          ...(reviewNote?.trim() ? { note: reviewNote.trim() } : {}),
        },
      ];

  const nextStatus: Request["status"] =
    !request.status || request.status === "Pending" ? "For Review" : request.status;

  const updatePayload = sanitizeFirestoreData({
    reviewedById: nextReviewerId,
    reviewedByName: reviewerName,
    reviewedAt: request.reviewedAt || nowIso,
    ...(reviewNote?.trim() ? { reviewNote: reviewNote.trim() } : {}),
    approvals: nextApprovals,
    status: nextStatus,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);

  return {
    performed: true,
    updatedRequest: {
      ...request,
      ...updatePayload,
    } as Request,
  };
}

export async function performRequestApprovalAction(params: {
  request: Request;
  approverUser?: User | null;
  approverName: string;
  actorUser?: User | null;
  role?: Department | null;
}): Promise<{ performed: boolean; updatedRequest: Request }> {
  const { request, approverUser, approverName, actorUser, role } = params;
  if (!request?.id || !canPerformSignatoryWorkflowAction(actorUser, role)) {
    return { performed: false, updatedRequest: request };
  }

  const isFromStock =
    request.requestAssociation === "FROM_STOCK" ||
    request.jobOrderId === "FROM_STOCK" ||
    Boolean(request.isStockRequisition);

  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const nextApproverId = approverUser?.id || request.approvedById || "";
  const label = isFromStock
    ? `${approverName} (Stock Request Approval)`
    : `${approverName} (Approved)`;

  const lastApproval = existingApprovals[existingApprovals.length - 1];
  const isAlreadySameLatest =
    Boolean(lastApproval) &&
    ((nextApproverId && lastApproval.userId === nextApproverId) ||
      (lastApproval.userName || "").toLowerCase().startsWith(approverName.trim().toLowerCase()));

  const nextApprovals = isAlreadySameLatest && request.status !== "Pending" && request.status !== "For Review"
    ? existingApprovals
    : [
        ...existingApprovals,
        {
          userId: approverUser?.id || actorUser?.id || "",
          userName: label,
          date: new Date().toISOString(),
        },
      ];

  const nextStatus: Request["status"] =
    !request.status || request.status === "Pending" || request.status === "For Review"
      ? "Approved"
      : request.status;

  const updatePayload = sanitizeFirestoreData({
    approvedById: nextApproverId,
    approvals: nextApprovals,
    status: nextStatus,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);

  return {
    performed: true,
    updatedRequest: {
      ...request,
      ...updatePayload,
    } as Request,
  };
}

export async function performRequestReceiptAction(params: {
  request: Request;
  receiverUser?: User | null;
  receiverName: string;
  actorUser?: User | null;
  role?: Department | null;
  inventoryCatalog?: InventoryItem[];
  inventoryCategories?: InventoryCategory[];
}): Promise<{ performed: boolean; updatedRequest: Request; didIssueStock: boolean; modeLabel: string }> {
  const {
    request,
    receiverUser,
    receiverName,
    actorUser,
    role,
    inventoryCatalog = [],
    inventoryCategories = [],
  } = params;

  if (!request?.id || !canPerformSignatoryWorkflowAction(actorUser, role)) {
    return { performed: false, updatedRequest: request, didIssueStock: false, modeLabel: "" };
  }

  const nowIso = new Date().toISOString();
  const isNonCurrentAsset =
    request.requestAssociation === "NON_CURRENT_ASSET" ||
    request.expenditureType === "CAPEX";
  const isForStock =
    !isNonCurrentAsset &&
    (request.requestAssociation === "FOR_STOCK" ||
      request.jobOrderId === "FOR_STOCK" ||
      Boolean(request.isPurchaseForStock));
  const isFromStock =
    !isNonCurrentAsset &&
    !isForStock &&
    (request.requestAssociation === "FROM_STOCK" ||
      request.jobOrderId === "FROM_STOCK" ||
      Boolean(request.isStockRequisition));

  // 1. Store Issuance (FROM_STOCK)
  if (isFromStock) {
    if (!request.isMovedFromStock && actorUser?.businessId) {
      let txUpdatedRequest: Request = request;
      await runTransaction(db, async (transaction) => {
        const requestRef = doc(db, "requests", request.id);
        const reqSnap = await transaction.get(requestRef);
        const currentReq = reqSnap.exists()
          ? ({ ...reqSnap.data(), id: reqSnap.id } as Request)
          : request;

        if (currentReq.isMovedFromStock) {
          const patch = sanitizeFirestoreData({
            receivedById: receiverUser?.id || "",
            receivedByName: receiverName,
            receivedDate: currentReq.receivedDate || nowIso,
            isReceived: true,
            isTreated: true,
            treatedAt: currentReq.treatedAt || nowIso,
            status: "Completed",
          });
          transaction.update(requestRef, patch);
          txUpdatedRequest = { ...currentReq, ...patch } as Request;
          return;
        }

        const reqItems: RequestItem[] = Array.isArray(currentReq.items) ? currentReq.items : [];
        const resolvedInvMap: Record<
          string,
          { ref: ReturnType<typeof doc> | null; snapData: InventoryItem | null; invId: string | null }
        > = {};

        for (const item of reqItems) {
          let targetInvId = item.inventoryItemId || null;
          if (!targetInvId && item.name) {
            const norm = item.name.trim().toLowerCase();
            const matched = inventoryCatalog.find(
              (inv) => (inv.name || "").trim().toLowerCase() === norm && !inv.isNonCurrentAsset
            );
            if (matched) targetInvId = matched.id;
          }
          if (targetInvId) {
            const invRef = doc(db, "inventory", targetInvId);
            const invSnap = await transaction.get(invRef);
            if (invSnap.exists()) {
              resolvedInvMap[item.id] = {
                ref: invRef,
                snapData: { ...invSnap.data(), id: invSnap.id } as InventoryItem,
                invId: targetInvId,
              };
            }
          }
        }

        const updatedItems: RequestItem[] = reqItems.map((it) => {
          const issueQty = it.utilizedQuantity !== undefined && it.utilizedQuantity > 0
            ? it.utilizedQuantity
            : Math.max(0, it.quantity || 0);
          return {
            ...it,
            utilizedQuantity: issueQty,
            inventoryItemId: it.inventoryItemId || resolvedInvMap[it.id]?.invId || null,
          };
        });

        for (const it of updatedItems) {
          const info = resolvedInvMap[it.id];
          const qtyToDeduct = it.utilizedQuantity || 0;
          if (info?.ref && info.snapData && qtyToDeduct > 0) {
            transaction.update(info.ref, {
              quantity: (info.snapData.quantity || 0) - qtyToDeduct,
            });
          } else if (!info?.ref && qtyToDeduct > 0 && it.name?.trim()) {
            const uncat = inventoryCategories.find(
              (c) => c.name.toLowerCase() === "uncategorized" || c.id === "uncategorized"
            );
            const newInvRef = doc(collection(db, "inventory"));
            transaction.set(
              newInvRef,
              sanitizeFirestoreData({
                name: it.name.trim(),
                quantity: -qtyToDeduct,
                price: it.price || 0,
                inventoryCategoryId: uncat?.id || "uncategorized",
                businessId: actorUser.businessId,
                createdAt: nowIso,
                isNonCurrentAsset: false,
                imageUrl: null,
                invoicePath: null,
              })
            );
            it.inventoryItemId = newInvRef.id;
          }
        }

        const issueNote = `Store Release / Issuance: Received by ${receiverName}. Processed by ${actorUser.name || "Accountant"}.`;
        const nextApprovals = [...(currentReq.approvals || [])];
        if (!nextApprovals.some((a) => (a.note || "").includes("Store Release / Issuance"))) {
          nextApprovals.push({
            userId: currentReq.approvedById || actorUser.id || "",
            userName: actorUser.name || "Accountant",
            date: nowIso,
            note: issueNote,
          });
        }

        const patch = sanitizeFirestoreData({
          items: updatedItems,
          status: "Completed",
          receivedById: receiverUser?.id || "",
          receivedByName: receiverName,
          receivedDate: currentReq.receivedDate || nowIso,
          issuedById: currentReq.issuedById || actorUser.id || "",
          issuedByName: currentReq.issuedByName || actorUser.name || "Accountant",
          isMovedFromStock: true,
          isReceived: true,
          isTreated: true,
          treatedAt: currentReq.treatedAt || nowIso,
          approvals: nextApprovals,
        });

        transaction.update(requestRef, patch);
        txUpdatedRequest = { ...currentReq, ...patch } as Request;
      });

      return {
        performed: true,
        updatedRequest: txUpdatedRequest,
        didIssueStock: true,
        modeLabel: "Store Issuance Completed",
      };
    }

    const patch = sanitizeFirestoreData({
      receivedById: receiverUser?.id || "",
      receivedByName: receiverName,
      receivedDate: request.receivedDate || nowIso,
      isReceived: true,
      isTreated: true,
      treatedAt: request.treatedAt || nowIso,
      status: "Completed",
    });
    await updateDoc(doc(db, "requests", request.id), patch);
    return {
      performed: true,
      updatedRequest: { ...request, ...patch } as Request,
      didIssueStock: false,
      modeLabel: "Receipt Confirmed",
    };
  }

  // 2. For Stock Restocking (stays Approved with isPurchased + isReceived for Warehouse Intake)
  if (isForStock) {
    const nextStatus: Request["status"] =
      !request.status || request.status === "Pending" ? "Approved" : request.status;
    const patch = sanitizeFirestoreData({
      receivedById: receiverUser?.id || "",
      receivedByName: receiverName,
      receivedDate: request.receivedDate || nowIso,
      isReceived: true,
      isPurchased: true,
      isDeskItem: true,
      status: nextStatus,
    });
    await updateDoc(doc(db, "requests", request.id), patch);
    return {
      performed: true,
      updatedRequest: { ...request, ...patch } as Request,
      didIssueStock: false,
      modeLabel: "Receipt & Purchase Confirmed",
    };
  }

  // 3. General Expense / Non-Current Asset -> Receipt confirmed & Completed
  const patch = sanitizeFirestoreData({
    receivedById: receiverUser?.id || "",
    receivedByName: receiverName,
    receivedDate: request.receivedDate || nowIso,
    isReceived: true,
    isTreated: true,
    treatedAt: request.treatedAt || nowIso,
    isDeskItem: true,
    status: "Completed",
  });
  await updateDoc(doc(db, "requests", request.id), patch);
  return {
    performed: true,
    updatedRequest: { ...request, ...patch } as Request,
    didIssueStock: false,
    modeLabel: "Receipt Confirmed & Completed",
  };
}
