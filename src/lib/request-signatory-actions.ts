import { collection, doc, getDoc, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { sanitizeFirestoreData } from "@/lib/utils";
import { hasActionPermission } from "@/lib/permissions";
import type { Department, InventoryCategory, InventoryItem, JobOrder, Request, RequestItem, User } from "@/lib/types";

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
    workflowStage: nextStatus === "Approved" || nextStatus === "Completed" ? "approved" : request.workflowStage,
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

export type RequisitionWorkflowTab =
  | "request"
  | "review"
  | "pending_approval"
  | "approved"
  | "cancelled";

export function getRequisitionWorkflowTab(req: Partial<Request>): RequisitionWorkflowTab {
  if (req.status === "Rejected" || req.workflowStage === "cancelled") {
    return "cancelled";
  }
  if (req.status === "Approved" || req.status === "Completed" || req.workflowStage === "approved") {
    return "approved";
  }
  if (req.workflowStage === "pending_approval") {
    return "pending_approval";
  }
  if (req.workflowStage === "review") {
    return "review";
  }
  if (req.status === "For Review") {
    return req.reviewedByName ? "pending_approval" : "review";
  }
  return "request";
}

export async function moveRequestToReview(params: {
  request: Request;
  reviewerUser: User;
  actorUser?: User | null;
  note?: string;
}): Promise<Request> {
  const { request, reviewerUser, actorUser, note } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const actorName = actorUser?.name || "Staff";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} → Moved for Review (${reviewerUser.name})`,
      date: nowIso,
      ...(note?.trim() ? { note: note.trim() } : {}),
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    status: "For Review" as const,
    workflowStage: "review" as const,
    assignedToIds: [reviewerUser.id],
    approvals: nextApprovals,
    cancelledReason: null,
    cancelledById: null,
    cancelledByName: null,
    cancelledAt: null,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);
  return { ...request, ...updatePayload } as Request;
}

export async function submitReviewedForApproval(params: {
  request: Request;
  approverUser: User;
  reviewerUser?: User | null;
  actorUser?: User | null;
  reviewNote?: string;
}): Promise<Request> {
  const { request, approverUser, reviewerUser, actorUser, reviewNote } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const reviewer = reviewerUser || actorUser;
  const reviewerName = reviewer?.name || "Reviewer";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: reviewer?.id || "",
      userName: `${reviewerName} (Reviewed → Sent to ${approverUser.name} for Approval)`,
      date: nowIso,
      ...(reviewNote?.trim() ? { note: reviewNote.trim() } : {}),
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    status: "For Review" as const,
    workflowStage: "pending_approval" as const,
    reviewedById: reviewer?.id || request.reviewedById || "",
    reviewedByName: reviewerName,
    reviewedAt: nowIso,
    reviewNote: reviewNote?.trim() || request.reviewNote || null,
    assignedToIds: [approverUser.id],
    approvals: nextApprovals,
    returnedForReviewReason: null,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);
  return { ...request, ...updatePayload } as Request;
}

export async function forwardRequestAfterReview(params: {
  request: Request;
  nextUser: User;
  nextAction: "next_review" | "for_approval";
  actorUser?: User | null;
  reviewComment?: string;
}): Promise<Request> {
  const { request, nextUser, nextAction, actorUser, reviewComment } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const actorName = actorUser?.name || "Reviewer";
  const cleanComment = (reviewComment || "").trim();
  const actionLabel =
    nextAction === "for_approval"
      ? `${actorName} (Reviewed → Sent to ${nextUser.name} for Approval)`
      : `${actorName} (Reviewed → Moved to ${nextUser.name} for Next Review)`;

  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: actionLabel,
      date: nowIso,
      ...(cleanComment ? { note: cleanComment } : {}),
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    status: "For Review" as const,
    workflowStage: nextAction === "for_approval" ? ("pending_approval" as const) : ("review" as const),
    reviewedById: actorUser?.id || request.reviewedById || "",
    reviewedByName: actorName,
    reviewedAt: nowIso,
    ...(cleanComment ? { reviewNote: cleanComment } : {}),
    assignedToIds: [nextUser.id],
    approvals: nextApprovals,
    returnedForReviewReason: null,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);
  return { ...request, ...updatePayload } as Request;
}

export async function returnRequestForReReview(params: {
  request: Request;
  reviewerUser: User;
  actorUser?: User | null;
  reason: string;
}): Promise<Request> {
  const { request, reviewerUser, actorUser, reason } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const actorName = actorUser?.name || "Approver";
  const cleanReason = reason.trim() || "Returned for second review.";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} (Returned to ${reviewerUser.name} for Re-Review)`,
      date: nowIso,
      note: cleanReason,
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    status: "For Review" as const,
    workflowStage: "review" as const,
    assignedToIds: [reviewerUser.id],
    returnedForReviewReason: cleanReason,
    returnedById: actorUser?.id || null,
    returnedByName: actorName,
    returnedAt: nowIso,
    approvals: nextApprovals,
    isDeskItem: true,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);
  return { ...request, ...updatePayload } as Request;
}

export async function cancelRequestAtReview(params: {
  request: Request;
  actorUser?: User | null;
  reason: string;
}): Promise<Request> {
  const { request, actorUser, reason } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(request.approvals) ? request.approvals : [];
  const actorName = actorUser?.name || "Reviewer";
  const cleanReason = reason.trim() || "Cancelled at review (not feasible).";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} (Cancelled)`,
      date: nowIso,
      note: cleanReason,
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    status: "Rejected" as const,
    workflowStage: "cancelled" as const,
    cancelledReason: cleanReason,
    cancelledById: actorUser?.id || null,
    cancelledByName: actorName,
    cancelledAt: nowIso,
    assignedToIds: [],
    approvals: nextApprovals,
  });

  await updateDoc(doc(db, "requests", request.id), updatePayload);
  return { ...request, ...updatePayload } as Request;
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

export interface SerialReviewStep {
  name: string;
  status: "reviewed" | "returned" | "pending";
  statusLabel: string;
  date?: string;
  note?: string;
}

/**
 * Builds the chronological serial list of reviewers and current pending reviewer/approver
 * (first person at the top, followed sequentially by each subsequent reviewer/holder).
 */
export function buildSerialReviewTrail(
  req: Partial<Request> | null | undefined,
  users: User[] = []
): SerialReviewStep[] {
  if (!req) return [];
  const trail: SerialReviewStep[] = [];
  const approvals = Array.isArray(req.approvals) ? req.approvals : [];

  for (const ap of approvals) {
    const rawName = (ap.userName || "").trim();
    if (!rawName) continue;
    const matchedUser = ap.userId ? users.find((u) => u.id === ap.userId) : undefined;
    const lowerRaw = rawName.toLowerCase();

    if (lowerRaw.includes("(reviewed")) {
      const cleanName =
        rawName.replace(/\s*\(reviewed[\s\S]*$/i, "").trim() || matchedUser?.name || rawName;
      trail.push({
        name: cleanName,
        status: "reviewed",
        statusLabel: "Reviewed",
        date: ap.date,
        note: (ap as any).note,
      });
    } else if (lowerRaw.includes("(returned")) {
      const cleanName =
        rawName.replace(/\s*\(returned[\s\S]*$/i, "").trim() || matchedUser?.name || rawName;
      trail.push({
        name: cleanName,
        status: "returned",
        statusLabel: "Returned",
        date: ap.date,
        note: (ap as any).note,
      });
    }
  }

  if (trail.length === 0 && req.reviewedByName && req.reviewedByName.trim()) {
    trail.push({
      name: req.reviewedByName.trim(),
      status: "reviewed",
      statusLabel: "Reviewed",
      date: req.reviewedAt ?? undefined,
      note: req.reviewNote ?? undefined,
    });
  }

  const isTerminal =
    req.status === "Approved" ||
    req.status === "Completed" ||
    req.status === "Rejected" ||
    (req.status as string) === "Cancelled" ||
    req.workflowStage === "approved" ||
    req.workflowStage === "cancelled";

  if (!isTerminal && Array.isArray(req.assignedToIds) && req.assignedToIds.length > 0) {
    const pendingLabel =
      req.workflowStage === "pending_approval"
        ? "Pending"
        : req.workflowStage === "review" || req.status === "For Review"
        ? "In Review"
        : "Pending";

    for (const id of req.assignedToIds) {
      const holder = users.find((u) => u.id === id);
      if (!holder?.name) continue;
      trail.push({
        name: holder.name,
        status: "pending",
        statusLabel: pendingLabel,
      });
    }
  }

  return trail;
}

export function formatSerialReviewTrailSummary(steps: SerialReviewStep[]): string {
  return steps.map((s, idx) => `${idx + 1}. ${s.name} (${s.statusLabel})`).join(" | ");
}

export function getJobOrderWorkflowTab(job: Partial<JobOrder> | null | undefined): RequisitionWorkflowTab {
  if (!job) return "request";
  if (job.workflowStage === "cancelled") return "cancelled";
  if (job.workflowStage === "approved" || job.approvedById) return "approved";
  if (job.workflowStage === "pending_approval") return "pending_approval";
  if (job.workflowStage === "review" || (job.assignedToIds && job.assignedToIds.length > 0)) return "review";
  return "request";
}

export async function moveJobOrderToReview(params: {
  jobOrder: JobOrder;
  reviewerUser: User;
  actorUser?: User | null;
  note?: string;
}): Promise<JobOrder> {
  const { jobOrder, reviewerUser, actorUser, note } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(jobOrder.approvals) ? jobOrder.approvals : [];
  const actorName = actorUser?.name || "Staff";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} → Moved for Review (${reviewerUser.name})`,
      date: nowIso,
      ...(note?.trim() ? { note: note.trim() } : {}),
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    workflowStage: "review" as const,
    assignedToIds: [reviewerUser.id],
    approvals: nextApprovals,
    cancelledReason: null,
    cancelledById: null,
    cancelledByName: null,
    cancelledAt: null,
  });

  await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
  return { ...jobOrder, ...updatePayload } as JobOrder;
}

export async function forwardJobOrderAfterReview(params: {
  jobOrder: JobOrder;
  nextUser: User;
  nextAction: "next_review" | "for_approval";
  actorUser?: User | null;
  reviewComment?: string;
}): Promise<JobOrder> {
  const { jobOrder, nextUser, nextAction, actorUser, reviewComment } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(jobOrder.approvals) ? jobOrder.approvals : [];
  const actorName = actorUser?.name || "Reviewer";
  const cleanComment = (reviewComment || "").trim();
  const actionLabel =
    nextAction === "for_approval"
      ? `${actorName} (Reviewed → Sent to ${nextUser.name} for Approval)`
      : `${actorName} (Reviewed → Moved to ${nextUser.name} for Next Review)`;

  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: actionLabel,
      date: nowIso,
      ...(cleanComment ? { note: cleanComment } : {}),
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    workflowStage: nextAction === "for_approval" ? ("pending_approval" as const) : ("review" as const),
    reviewedById: actorUser?.id || jobOrder.reviewedById || "",
    reviewedByName: actorName,
    reviewedAt: nowIso,
    ...(cleanComment ? { reviewNote: cleanComment } : {}),
    assignedToIds: [nextUser.id],
    approvals: nextApprovals,
    returnedForReviewReason: null,
  });

  await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
  return { ...jobOrder, ...updatePayload } as JobOrder;
}

export async function returnJobOrderForReReview(params: {
  jobOrder: JobOrder;
  reviewerUser: User;
  actorUser?: User | null;
  reason: string;
}): Promise<JobOrder> {
  const { jobOrder, reviewerUser, actorUser, reason } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(jobOrder.approvals) ? jobOrder.approvals : [];
  const actorName = actorUser?.name || "Approver";
  const cleanReason = reason.trim() || "Returned for second review.";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} (Returned for Re-Review → ${reviewerUser.name})`,
      date: nowIso,
      note: cleanReason,
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    workflowStage: "review" as const,
    returnedForReviewReason: cleanReason,
    assignedToIds: [reviewerUser.id],
    approvals: nextApprovals,
  });

  await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
  return { ...jobOrder, ...updatePayload } as JobOrder;
}

export async function cancelJobOrderAtReview(params: {
  jobOrder: JobOrder;
  actorUser?: User | null;
  reason: string;
}): Promise<JobOrder> {
  const { jobOrder, actorUser, reason } = params;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(jobOrder.approvals) ? jobOrder.approvals : [];
  const actorName = actorUser?.name || "Reviewer";
  const cleanReason = reason.trim() || "Cancelled during review.";
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: actorUser?.id || "",
      userName: `${actorName} (Cancelled)`,
      date: nowIso,
      note: cleanReason,
    },
  ];

  const updatePayload = sanitizeFirestoreData({
    workflowStage: "cancelled" as const,
    cancelledReason: cleanReason,
    cancelledById: actorUser?.id || "",
    cancelledByName: actorName,
    cancelledAt: nowIso,
    assignedToIds: [],
    approvals: nextApprovals,
  });

  await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
  return { ...jobOrder, ...updatePayload } as JobOrder;
}

export async function approveJobOrderInSequence(params: {
  jobOrder: JobOrder;
  actorUser: User;
  authorizerUser?: User | null;
  approvalNote?: string;
}): Promise<JobOrder> {
  const { jobOrder, actorUser, authorizerUser, approvalNote } = params;
  const finalAuthorizer = authorizerUser || actorUser;
  const nowIso = new Date().toISOString();
  const existingApprovals = Array.isArray(jobOrder.approvals) ? jobOrder.approvals : [];
  const cleanNote = (approvalNote || "").trim();
  const nextApprovals = [
    ...existingApprovals,
    {
      userId: finalAuthorizer.id,
      userName: `${finalAuthorizer.name} (Authorized)`,
      date: nowIso,
      ...(cleanNote ? { note: cleanNote } : {}),
    },
  ];

  const nextStatus: JobOrder["status"] =
    !jobOrder.status || jobOrder.status === "Not Started" ? "In Progress" : jobOrder.status;

  const updatePayload = sanitizeFirestoreData({
    status: nextStatus,
    workflowStage: "approved" as const,
    approvedById: finalAuthorizer.id,
    authorizedSignatory: finalAuthorizer.name,
    authorizedSignatoryTitle: finalAuthorizer.portfolio || finalAuthorizer.department || "",
    assignedToIds: [],
    approvals: nextApprovals,
  });

  await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
  return { ...jobOrder, ...updatePayload } as JobOrder;
}
