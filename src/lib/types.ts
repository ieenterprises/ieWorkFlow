import type { AnyPermission } from "./permissions";
export type { AnyPermission };

export type Role = Department;

export type BranchType = {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  businessId?: string;
  isMain?: boolean;
};

export type ChatMessage = {
  id: string;
  businessId: string;
  senderId: string;
  receiverId?: string; // For individual chats
  groupId?: string; // For group chats
  content: string;
  timestamp: string;
  isRead?: boolean; // For individual chats
  readBy?: { [userId: string]: boolean }; // For group chats
  attachments?: Attachment[];
  replyTo?: {
    messageId: string;
    senderName: string;
    content: string;
  };
};

export type Group = {
    id: string;
    name: string;
    members: { id: string; name: string; avatar_url: string | null }[];
    creatorId: string;
    businessId: string;
    createdAt: string;
};


export type AssetReport = {
  id: string;
  assetIds: string[];
  assetNames: string[];
  report: string;
  reportedBy?: string; 
  requestedBy?: string; // User ID of who initiated the request OR who a direct submission is for
  assignedToIds?: string[]; // User IDs the request was assigned to
  status: 'Pending' | 'Submitted' | 'Acknowledged';
  requestDate: string;
  submissionDate?: string;
  businessId: string;
  isRequestCreated?: boolean;
  requestId?: string | null;
  purchaseOrderNumber?: string | null;
};


export type DailyLogAttachment = {
  name: string;
  url: string;
  type: string;
  size?: number;
  path?: string;
  tags?: string[];
};

export type DailyLog = {
  id: string;
  businessId: string;
  title: string;
  category?: 'Waybill' | 'Delivery' | 'Stock Intake' | 'Job Note' | 'Workshop Activity' | 'General' | string;
  description: string;
  date: string;
  time?: string;
  loggedById: string;
  loggedByName: string;
  attachments?: DailyLogAttachment[];
  isTreated: boolean;
  treatedAt?: string | null;
  treatedById?: string | null;
  treatedByName?: string | null;
  createdAt: string;
  isFiled?: boolean;
  filedFolderPath?: string | null;
  filedAt?: string | null;
  filedById?: string | null;
  filedByName?: string | null;
  tags?: string[];
  linkedJobOrderId?: string | null;
  linkedJobOrderNumber?: string | null;
  linkedRequestId?: string | null;
  linkedRequestNumber?: string | null;
  linkedInventoryItemId?: string | null;
  linkedInventoryItemName?: string | null;
};

export type Note = {
  id: string;
  userId: string;
  businessId: string;
  content: string;
  updatedAt: string;
};

export type BankAccount = {
    id: string;
    accountName: string;
    accountNumber: string;
    bankName: string;
    sortCode?: string | null;
    swiftCode?: string | null;
    correspondingBank?: string | null;
};

export type Business = {
    id: string;
    name: string;
    owner_id: string;
    created_at: string;
    address?: string;
    logoUrl?: string | null;
    headerBannerUrl?: string | null;
    headerStyle?: 'standard' | 'banner';
    slogan?: string;
    email?: string;
    phone?: string;
    subscriptionEndDate?: string | null;
    subscriptionStartDate?: string | null;
    bankAccounts?: BankAccount[];
    themeColors?: string[]; // Array of 4 hex colors: Business Name, Table Header BG, Quote Total BG, Invoice Total BG
    registrationNumber?: string | null; // e.g. RC-38989
    taxIdentificationNumber?: string | null; // e.g. TIN-119398843894
    defaultPoTerms?: string | null;
    apiKey?: string | null; // Single API Key for REST API and MCP/CLI
    apiKeyCreatedAt?: string;
}

export type SubscriptionRequest = {
    id: string;
    businessId: string;
    businessName: string;
    requestedById: string;
    date: string;
    duration: number; // in months
    selectedFeatures: FeatureSettings;
    totalCost: number;
    proofOfPaymentUrl?: string;
    status: 'Pending' | 'Approved' | 'Rejected';
};

export type OfflineAction = {
    id: string; // Document ID to act upon
    collection: string;
    type: 'delete' | 'restore'; // Can be expanded to 'create', 'update'
    timestamp: string;
    payload?: any; // To hold data for complex actions like restore
};

export interface FileItem {
  name: string;
  type: 'file' | 'folder';
  metadata: {
    size: number;
    contentType?: string | undefined;
    updated: string;
    timeCreated: string;
    customMetadata?: Record<string, string>;
  };
  tags?: string[];
  description?: string;
  linkedEntityType?: 'job_order' | 'request' | 'inventory' | 'daily_log' | 'none';
  linkedEntityId?: string | null;
  linkedEntityName?: string | null;
}

export type DocumentReference = {
    path: string;
    isPrivate?: boolean;
    name?: string;
    url?: string;
    source?: 'upload' | 'file-manager' | 'camera' | string;
    tags?: string[];
    originalName?: string;
    type?: string;
    contentType?: string;
    size?: number;
    waybillId?: string;
    waybillNumber?: string;
    uploadedAt?: string;
    uploadedBy?: string;
}

export interface FileMetadataRecord {
  id: string;
  businessId: string;
  path: string;
  name: string;
  type: 'file' | 'folder';
  tags: string[];
  description?: string;
  linkedEntityType?: 'job_order' | 'request' | 'inventory' | 'daily_log' | 'none';
  linkedEntityId?: string | null;
  linkedEntityName?: string | null;
  createdAt: string;
  updatedAt: string;
  updatedById?: string | null;
  updatedByName?: string | null;
}

export type RentalCharge = {
    id: string;
    name: string;
    amount: number;
    description?: string;
};

export type JobOrderItem = {
    id: string;
    serialNumber: string;
    partNumber?: string;
    description: string;
    quantity: number;
    remark: string;
    price?: number;
    rentalDays?: number | null;
    completedStages?: string[];
    isCompleted?: boolean;
    completedQuantity?: number;
    waybilled?: boolean;
    waybilledQuantity?: number;
    returned?: boolean;
    returnDocumentPath?: string;
    inventoryItemId?: string | null;
    preRentalInspected?: boolean;
    preRentalInspectedAt?: string;
    preRentalInspectedBy?: string;
    returnPendingInspection?: boolean;
    returnReceivedAt?: string;
    returnReceivedBy?: string;
    returnInspected?: boolean;
    returnInspectedAt?: string;
    returnInspectedBy?: string;
    returnCondition?: 'Good' | 'Fair' | 'Damaged' | 'Requires Maintenance' | string;
    returnInspectionNotes?: string;
    stockDeductedQuantity?: number;
};

export type CertificateFeature = {
    id: string;
    name: string;
    status: string[];
};

export type CertificateStatusOption = {
    id: string;
    name: string;
};

export type CustomSupplierProfile = {
    name: string;
    address?: string;
    logoUrl?: string | null;
    headerBannerUrl?: string | null;
    headerStyle?: 'standard' | 'banner';
    email?: string;
    phone?: string;
    slogan?: string;
};

export type CustomCertificateSection = {
    id: string;
    title: string;
    content: string;
    options?: CertificateStatusOption[];
    selectedOptions?: string[];
};

export type Certificate = {
    id: string;
    jobOrderId: string;
    jobOrderItemId: string;
    customer: string;
    customerInitial?: string;
    supplier: string;
    supplierInitial?: string;
    location: string;
    certificateNumber: string;
    poRef: string;
    inspectionDate: string;
    materialDescription: string;
    serialBatchNo: string[];
    quantity: string;
    materialGrade: string;
    scopeOfWork: string;
    typeOfInspection: string[]; 
    postRepairTreatment: string[];
    threadFeatureATitle: string;
    threadFeatureBTitle: string;
    threadFeaturesA: CertificateFeature[];
    threadFeaturesB: CertificateFeature[];
    customSections?: CustomCertificateSection[];
    generalCondition: string;
    selectedGeneralConditions?: string[];
    remarks: string;
    inspectorName: string;
    inspectorQualification: string;
    isoLogoUrl?: string | null;
    useBusinessProfile: boolean;
    customSupplierProfile?: CustomSupplierProfile | null;
}


export type Payment = {
    id: string;
    amount: number;
    date: string;
    method: string;
    currency?: string;
    exchangeRate?: number;
    originalAmount?: number;
};

export type PaymentStatus = 'Unpaid' | 'Partially Paid' | 'Fully Paid';

export type JobMovement = {
    id: string;
    date: string;
    type: 'Customer' | 'Partner' | 'Return';
    recipientName: string;
    recipientAddress: string;
    details: string;
    items: string[]; // List of item descriptions
    waybillId?: string | null;
    itemDetails?: { id: string; quantity: number }[];
};

export type GeneratedDocumentType = 'List' | 'Quote' | 'Invoice' | 'Waybill' | 'Full Report' | 'Proforma Invoice' | 'Requisition';

export type GeneratedDocumentRecord<T = JobOrderItem> = {
    id: string;
    type: GeneratedDocumentType;
    date: string;
    generatedById?: string | null;
    generatedByName?: string | null;
    documentNumber?: string | null;
    items: T[];
    totalItemsInJob?: number;
    selectedTaxes?: Tax[];
    selectedBankAccounts?: BankAccount[];
    hidePrices?: boolean;
    recipientType?: 'Customer' | 'Partner' | null;
    recipientName?: string | null;
    recipientAddress?: string | null;
    remark?: string | null;
    action?: 'PDF' | 'Excel' | 'Saved' | 'Printed';
    pdfUrl?: string | null;
    pdfPath?: string | null;
    displayCurrency?: string | null;
    conversionRate?: number | null;
    rateDate?: string | null;
    isRateLocked?: boolean | null;
    splitPercentage?: number | null;
    poNumber?: string | null;
    poSuffix?: string | null;
    waybillId?: string | null;
    waybillNumber?: string | null;
    waybillTrancheSuffix?: string | null;
    authorizedSignatory?: string | null;
    authorizedSignatoryTitle?: string | null;
    signerName?: string | null;
    signerSignatureUrl?: string | null;
    customerSignatory?: string | null;
    requesterSignatory?: string | null;
    requesterSignatoryTitle?: string | null;
    requesterSignerName?: string | null;
    requesterSignatureUrl?: string | null;
    reviewerSignatory?: string | null;
    reviewerSignatoryTitle?: string | null;
    reviewerSignerName?: string | null;
    reviewerSignatureUrl?: string | null;
    authorizerSignatory?: string | null;
    authorizerSignatoryTitle?: string | null;
    authorizerSignerName?: string | null;
    authorizerSignatureUrl?: string | null;
    receivedBySignatory?: string | null;
    receivedBySignatoryTitle?: string | null;
    receivedBySignerName?: string | null;
    receivedBySignatureUrl?: string | null;
    headerStyle?: 'standard' | 'banner' | null;
    jobOrderSnapshot?: Partial<JobOrder> | null;
    requestSnapshot?: Partial<Request> | null;
    rentalDays?: number | null;
    rentalStartDate?: string | null;
    rentalEndDate?: string | null;
    rentalCharges?: RentalCharge[] | null;
    discount?: number | null;
    discountPercentage?: number | null;
    vat?: number | null;
    vatPercentage?: number | null;
    finalCost?: number | null;
    showSortCode?: boolean | null;
    showSwiftCode?: boolean | null;
    showCorrespondingBank?: boolean | null;
    paymentTerms?: string | null;
    poShipToName?: string | null;
    poShipToAddress?: string | null;
    poQuoteRef?: string | null;
    poValidity?: string | null;
    poTermsAndConditions?: string | null;
    poDisplayMode?: PoDisplayMode | null;
    hideInvoicePaymentStatus?: boolean | null;
    isVendorMode?: boolean | null;
    hideRentalTotal?: boolean | null;
    initiatorName?: string | null;
    initiatorEmail?: string | null;
    initiatorPortfolio?: string | null;
    signedWaybillDocument?: DocumentReference | null;
    mergedAttachments?: {
        waybill?: boolean;
        po?: boolean;
        request?: boolean;
        paymentMade?: boolean;
        supplierReceipt?: boolean;
    } | null;
    waybillIds?: string[] | null;
    mergedWaybillIds?: string[] | null;
};

export function getClientDeliveryWaybills(jobOrder?: Partial<JobOrder> | null): GeneratedDocumentRecord[] {
    if (!jobOrder || !Array.isArray(jobOrder.generatedHistory)) return [];
    return jobOrder.generatedHistory.filter(
        h => h.type === 'Waybill' && (h.recipientType === 'Customer' || !h.recipientType || h.recipientType !== 'Partner')
    );
}

/**
 * Aggregates all delivered line items across one or more selected Customer Delivery Waybills,
 * summing delivered quantities for items split across multiple dispatch days and excluding
 * any job order items not present on the selected waybills.
 */
export function buildAggregatedItemsForWaybills(
    jobOrder: Partial<JobOrder> | null | undefined,
    selectedWaybills: GeneratedDocumentRecord[]
): JobOrderItem[] {
    if (!jobOrder || selectedWaybills.length === 0) return [...(jobOrder?.items || [])];

    const masterItems = jobOrder.items || [];
    const byId = new Map<string, JobOrderItem>();
    const order: string[] = [];

    selectedWaybills.forEach((wb) => {
        const lineItems = wb.items && wb.items.length > 0 ? wb.items : masterItems;
        lineItems.forEach((wbItem) => {
            const joItem = masterItems.find((j) => j.id === wbItem.id);
            const deliveredQty =
                wbItem.quantity !== undefined && wbItem.quantity !== null && Number(wbItem.quantity) > 0
                    ? Number(wbItem.quantity)
                    : joItem?.quantity || 1;
            const unitPrice =
                wbItem.price !== undefined && wbItem.price !== null && Number(wbItem.price) > 0
                    ? Number(wbItem.price)
                    : joItem?.price || 0;

            const existing = byId.get(wbItem.id);
            if (existing) {
                byId.set(wbItem.id, {
                    ...existing,
                    quantity: (existing.quantity || 0) + deliveredQty,
                });
            } else {
                order.push(wbItem.id);
                byId.set(wbItem.id, {
                    ...(joItem || {}),
                    ...wbItem,
                    quantity: deliveredQty,
                    price: unitPrice,
                    rentalDays: wbItem.rentalDays ?? joItem?.rentalDays ?? jobOrder.rentalDays,
                    partNumber: wbItem.partNumber || joItem?.partNumber || '',
                } as JobOrderItem);
            }
        });
    });

    return order.map((id) => byId.get(id)!).filter(Boolean);
}

/**
 * Collects uploaded Signed Customer Waybill documents for a job order, deduplicated by path.
 * When `trancheWaybillId` (single ID or array of IDs) is provided, returns all signed waybill
 * copies matching those selected tranches (`isTrancheExact: true`).
 */
export function getSignedCustomerWaybills(
    jobOrder?: Partial<JobOrder> | null,
    trancheWaybillId?: string | string[] | null
): { docs: DocumentReference[]; allDocs: DocumentReference[]; isTrancheExact: boolean } {
    if (!jobOrder) return { docs: [], allDocs: [], isTrancheExact: false };

    const seen = new Set<string>();
    const allDocs: DocumentReference[] = [];
    const pushUnique = (docRef?: DocumentReference | null) => {
        if (!docRef || !docRef.path || seen.has(docRef.path)) return;
        seen.add(docRef.path);
        allDocs.push(docRef);
    };

    const clientWbs = getClientDeliveryWaybills(jobOrder);
    clientWbs.forEach(wb => {
        if (wb.signedWaybillDocument) {
            pushUnique({
                ...wb.signedWaybillDocument,
                waybillId: wb.signedWaybillDocument.waybillId || wb.id,
                waybillNumber: wb.signedWaybillDocument.waybillNumber || wb.documentNumber || undefined,
            });
        }
    });

    (jobOrder.signedWaybillDocuments || []).forEach(docRef => {
        if (typeof docRef === 'string') {
            pushUnique({ path: docRef, isPrivate: false });
        } else {
            pushUnique(docRef);
        }
    });

    const targetIds = Array.isArray(trancheWaybillId)
        ? trancheWaybillId.filter(Boolean)
        : trancheWaybillId
        ? [trancheWaybillId]
        : [];

    if (targetIds.length > 0) {
        const idSet = new Set(targetIds);
        const trancheExact = allDocs.filter(d => d.waybillId && idSet.has(d.waybillId));
        if (trancheExact.length > 0) {
            return { docs: trancheExact, allDocs, isTrancheExact: true };
        }
        return { docs: [], allDocs, isTrancheExact: false };
    }

    return { docs: allDocs, allDocs, isTrancheExact: allDocs.length > 0 };
}

export function getMovementWaybills(jobOrder?: Partial<JobOrder> | null): GeneratedDocumentRecord[] {
    if (!jobOrder || !Array.isArray(jobOrder.generatedHistory)) return [];
    return jobOrder.generatedHistory.filter(
        h => h.type === 'Waybill' && h.recipientType === 'Partner'
    );
}

/**
 * Returns the quantity of an item delivered to the Original Customer
 * (excluding Third-Party Partner outsourcing waybills/movements).
 */
export function getEffectiveItemCustomerDeliveredQty(
    jobOrder: Partial<JobOrder> | null | undefined,
    item: JobOrderItem
): number {
    const totalQty = Math.max(1, item.quantity || 1);
    const rawWaybilledQty = item.waybilledQuantity ?? (item.waybilled ? totalQty : 0);

    const clientWaybills = getClientDeliveryWaybills(jobOrder);
    const partnerWaybills = getMovementWaybills(jobOrder);
    const movements = jobOrder?.movements || [];
    const hasPartnerMovement = movements.some(m => m.type === 'Partner');
    const hasCustomerMovement = movements.some(m => m.type === 'Customer');
    const hasSignedWaybill = getSignedCustomerWaybills(jobOrder).allDocs.length > 0;
    const isJobDone = ['Completed', 'Billed', 'Rented Out'].includes(jobOrder?.status || '');

    let sumClientWb = 0;
    if (clientWaybills.length > 0) {
        const descLower = (item.description || '').trim().toLowerCase();
        clientWaybills.forEach(wb => {
            const matched = (wb.items || []).find(
                it => it.id === item.id || (descLower && (it.description || '').trim().toLowerCase() === descLower)
            );
            if (matched) sumClientWb += (matched.quantity || 1);
        });
    }

    if (partnerWaybills.length > 0 || (hasPartnerMovement && !hasCustomerMovement)) {
        if (clientWaybills.length > 0) {
            return Math.min(totalQty, rawWaybilledQty > 0 ? Math.min(rawWaybilledQty, sumClientWb) : (hasCustomerMovement || hasSignedWaybill ? sumClientWb : 0));
        }
        if (!isJobDone) {
            return 0;
        }
    }

    if (rawWaybilledQty === 0 && sumClientWb > 0 && (hasCustomerMovement || hasSignedWaybill || isJobDone)) {
        return Math.min(totalQty, sumClientWb);
    }

    return Math.min(totalQty, rawWaybilledQty);
}

/**
 * Core rule: An item can be completed and not yet delivered,
 * but an item CANNOT be delivered to the customer and still be pending.
 * Takes whichever is higher: max(workshopCompletedQty, customerDeliveredQty),
 * or full quantity if the job itself is already Completed / Billed / Rented Out.
 */
export function getEffectiveItemCompletedQty(
    jobOrder: Partial<JobOrder> | null | undefined,
    item: JobOrderItem
): number {
    const totalQty = Math.max(1, item.quantity || 1);
    if (jobOrder?.status === 'Completed' || jobOrder?.status === 'Billed' || jobOrder?.status === 'Rented Out') {
        return totalQty;
    }
    const workshopCompletedQty = item.completedQuantity ?? (item.isCompleted ? totalQty : 0);
    const customerDeliveredQty = getEffectiveItemCustomerDeliveredQty(jobOrder, item);
    return Math.min(totalQty, Math.max(workshopCompletedQty, customerDeliveredQty));
}

/**
 * Resolves default system pending remarks ("Pending", "In Fabrication / Workshop")
 * to "Completed", preserving any custom user-entered remark.
 */
export function resolveCompletedItemRemark(remark?: string): string {
    const raw = remark ?? '';
    const norm = raw.trim().toLowerCase();
    if (norm === 'pending' || norm === 'in fabrication / workshop') {
        return 'Completed';
    }
    return raw;
}

/**
 * Automatically resolves default system pending remarks ("Pending", "In Fabrication / Workshop")
 * to "Completed" once all units of the item are completed/delivered, while preserving any custom user remark.
 */
export function getEffectiveItemRemark(
    jobOrder: Partial<JobOrder> | null | undefined,
    item: JobOrderItem
): string {
    const totalQty = Math.max(1, item.quantity || 1);
    if (getEffectiveItemCompletedQty(jobOrder, item) >= totalQty) {
        return resolveCompletedItemRemark(item.remark);
    }
    return item.remark ?? '';
}

export interface ClientPurchaseOrderEntry {
    id: string;
    poNumber: string;
    percentage?: number | null;
    suffix?: string;
}

export function getJobOrderPOs(jobOrder?: Partial<JobOrder> | null): ClientPurchaseOrderEntry[] {
    if (!jobOrder) return [];
    if (Array.isArray(jobOrder.poNumbers) && jobOrder.poNumbers.length > 0) {
        return jobOrder.poNumbers
            .filter(p => p && (typeof p === 'string' ? Boolean((p as string).trim()) : Boolean(p.poNumber && p.poNumber.trim())))
            .map((p, idx) => {
                const defaultSuffix = String.fromCharCode(65 + idx);
                if (typeof p === 'string') {
                    return { id: `po_${idx}`, poNumber: (p as string).trim(), suffix: defaultSuffix };
                }
                return {
                    id: p.id || `po_${idx}`,
                    poNumber: p.poNumber.trim(),
                    percentage: typeof p.percentage === 'number' ? p.percentage : null,
                    suffix: p.suffix || defaultSuffix,
                };
            });
    }
    if (jobOrder.poNumber && jobOrder.poNumber.trim()) {
        return [{ id: 'po_0', poNumber: jobOrder.poNumber.trim(), suffix: 'A' }];
    }
    return [];
}

export interface AppliedJobTax {
    id: string;
    name: string;
    rate: number;
    amount?: number | null;
    type?: 'Included' | 'Added';
}

export type JobOrder = {
    id: string;
    jobOrderNumber: string;
    customerId: string;
    customerName: string;
    customerAddress?: string | null;
    date: string;
    createdAt?: string;
    created_at?: string;
    expirationExtendedAt?: string | null;
    selfDeletedReason?: string;
    type: 'Quote' | 'Order' | 'Rental';
    rentalDays?: number | null;
    rentalStartDate?: string | null;
    rentalEndDate?: string | null;
    rentalRatePerDay?: number | null;
    rentalCharges?: RentalCharge[];
    status: 'Not Started' | 'In Progress' | 'Completed' | 'Billed' | 'Rented Out';
    paymentStatus: PaymentStatus;
    payments: Payment[];
    currency?: string;
    exchangeRate?: number;
    rateDate?: string;
    isRateLocked?: boolean;
    headerStyle?: 'standard' | 'banner' | null;
    items: JobOrderItem[];
    businessId: string;
    requestDocuments?: DocumentReference[];
    customerRequestDocuments?: DocumentReference[];
    deadline?: string;
    finalCost?: number;
    discount?: number | null;
    discountPercentage?: number | null;
    vat?: number | null;
    vatPercentage?: number | null;
    otherTaxes?: AppliedJobTax[] | null;
    isTreated?: boolean;
    treatedAt?: string;
    isFiled?: boolean;
    filedFolderPath?: string | null;
    filedAt?: string | null;
    isDeskItem?: boolean;
    deskOrigin?: 'ACCOUNTANT_DESK' | 'REGISTRY_IMPORT' | string;
    generalRemark?: string;
    movements?: JobMovement[];
    generatedHistory?: GeneratedDocumentRecord[];
    poNumber?: string;
    poNumbers?: ClientPurchaseOrderEntry[];
    poDocuments?: DocumentReference[];
    signedWaybillDocuments?: DocumentReference[] | null;
    poBypass?: {
        bypassed: boolean;
        authorizedById: string;
        authorizedByName: string;
        reason?: string;
        bypassedAt: string;
    } | null;
    contactPerson?: string;
    description?: string;
    createdBy?: string;
    workflowStage?: 'request' | 'review' | 'pending_approval' | 'approved' | 'cancelled';
    assignedToIds?: string[];
    approvals?: { userId: string; userName: string; date: string; note?: string; }[];
    reviewedById?: string | null;
    reviewedByName?: string | null;
    reviewedAt?: string | null;
    reviewNote?: string | null;
    returnedForReviewReason?: string | null;
    approvedById?: string | null;
    authorizedSignatory?: string | null;
    authorizedSignatoryTitle?: string | null;
    cancelledById?: string | null;
    cancelledByName?: string | null;
    cancelledAt?: string | null;
    cancelledReason?: string | null;
    isMerged?: boolean;
    mergedFromJobOrders?: (Partial<JobOrder> & {
        id: string;
        jobOrderNumber?: string;
        date?: string;
        finalCost?: number;
        customerName?: string;
        description?: string;
    })[];
};

export type InventoryCategory = {
    id: string;
    name: string;
    businessId: string;
};

export type ExpenseCategory = {
    id: string;
    name: string;
    businessId: string;
    type: 'Cost of Sales (for Income Statement)' | 'Operating Expense (for Income Statement)' | 'Non-Current Asset (for Balance Sheet)';
};

export type InventoryItem = {
    id: string;
    name: string;
    quantity: number;
    uom?: string | null;
    price: number;
    businessId: string;
    inventoryCategoryId: string;
    imageUrl?: string | null;
    type?: 'Raw Material' | 'Finished Good';
    invoicePath?: string | null;
    createdAt?: string;
    isNonCurrentAsset?: boolean;
    assetRequestId?: string | null;
    stockAcquisitionType?: 'OPENING_STOCK' | 'DIRECT_PURCHASE_PAID' | 'DIRECT_PURCHASE_UNPAID' | string;
    purchaseRequestId?: string | null;
    purchaseOrderNumber?: string | null;
    vendorName?: string | null;
    currency?: string;
    exchangeRate?: number;
    documents?: DocumentReference[];
}

export type RequestItem = {
    id: string;
    name: string;
    quantity: number;
    uom?: string | null;
    price: number;
    inventoryItemId: string | null;
    utilizedQuantity?: number;
    inspectedQuantity?: number;
    returned?: boolean;
    returnedQuantity?: number;
    returnedAt?: string;
    returnedBy?: string;
    returnNotes?: string;
}

export type MovingItem = RequestItem & {
    inventoryCategoryId?: string;
    imageFile?: File | null;
    invoiceFile?: File | null;
    waybillFile?: File | null;
};

export type DepreciationEntry = {
    date: string;
    amount: number;
    method: 'Straight-Line' | 'Reducing Balance' | 'Sum of Years\' Digits';
};

export type CapitalAllowanceEntry = {
    date: string;
    initialAllowance: number;
    annualAllowance: number;
};

export type SaleDetails = {
    salePrice: number;
    saleDate: string;
    buyerName?: string;
    payments?: Payment[];
    description?: string;
    paymentStatus?: PaymentStatus;
    saleDocuments?: DocumentReference[];
};

export type PoDisplayMode =
    | 'supplier_and_terms'
    | 'supplier_only'
    | 'supplier_and_buyer'
    | 'terms_only'
    | 'all'
    | 'none';

export type Request = {
    id: string;
    purchaseOrderNumber?: string;
    jobOrderId?: string;
    requestAssociation?: 'GENERAL_EXPENSE' | 'FOR_STOCK' | 'FROM_STOCK' | string;
    requestedById: string;
    requesterName?: string;
    createdBy?: string; // ID of the user who actually created the request
    assignedToIds?: string[];
    reviewedById?: string | null;
    reviewedByName?: string | null;
    reviewedAt?: string | null;
    reviewNote?: string | null;
    approvedById?: string;
    receivedByName?: string;
    receivedById?: string;
    approvals?: { userId: string; userName: string; date: string; note?: string }[];
    approvalHierarchy?: { level: number; userIds: string[] }[];
    currentApprovalLevel?: number;
    vendorName?: string;
    vendorId?: string;
    vendorAddress?: string | null;
    vendorContactPerson?: string | null;
    vendorEmail?: string | null;
    vendorPhone?: string | null;
    vendorCode?: string | null;
    buyerContactName?: string | null;
    shipToName?: string | null;
    shipToAddress?: string | null;
    quoteRefNumber?: string | null;
    validityPeriod?: string | null;
    termsAndConditions?: string | null;
    poDisplayMode?: PoDisplayMode | null;
    date: string;
    status: 'Pending' | 'For Review' | 'Approved' | 'Rejected' | 'Completed';
    workflowStage?: 'request' | 'review' | 'pending_approval' | 'approved' | 'cancelled' | null;
    returnedForReviewReason?: string | null;
    returnedById?: string | null;
    returnedByName?: string | null;
    returnedAt?: string | null;
    cancelledReason?: string | null;
    cancelledById?: string | null;
    cancelledByName?: string | null;
    cancelledAt?: string | null;
    paymentStatus: PaymentStatus;
    payments: Payment[];
    currency?: string;
    exchangeRate?: number;
    rateDate?: string;
    isRateLocked?: boolean;
    items: RequestItem[];
    totalCost: number;
    discount?: number | null;
    discountPercentage?: number | null;
    businessId: string;
    requestDocuments?: DocumentReference[];
    customerRequestDocuments?: DocumentReference[];
    paymentMadeDocuments?: DocumentReference[];
    supplierReceiptDocuments?: DocumentReference[];
    description?: string;
    isMovedToInventory?: boolean;
    isStockRequisition?: boolean;
    expenseCategoryId?: string;
    expenseCategoryName?: string;
    expenditureType?: 'Expense' | 'CAPEX';
    // Depreciation fields
    depreciationMethod?: 'Straight-Line' | 'Reducing Balance' | 'Sum of Years\' Digits' | 'Capital Allowance';
    usefulLife?: number;
    salvageValue?: number;
    depreciationRate?: number; // For Reducing Balance
    depreciationEntries?: DepreciationEntry[];
    capitalAllowanceEntries?: CapitalAllowanceEntry[]; // For tax purposes
    saleDetails?: SaleDetails;
    isTreated?: boolean;
    treatedAt?: string;
    isFiled?: boolean;
    filedFolderPath?: string | null;
    filedAt?: string | null;
    isDeskItem?: boolean;
    deskOrigin?: 'ACCOUNTANT_DESK' | 'REGISTRY_IMPORT' | string;
    isRemovedFromStockDesk?: boolean;
    stockDeskOrigin?: string;
    isMovedFromStock?: boolean;
    isPurchaseForStock?: boolean;
    invoicePath?: string;
    receivedDate?: string;
    receiptNote?: string;
    receiptChannel?: string;
    isReceived?: boolean;
    isDisbursed?: boolean;
    isPurchased?: boolean;
    issuedByName?: string;
    issuedById?: string;
    isMerged?: boolean;
    mergedFromRequests?: (Partial<Request> & {
      id: string;
      purchaseOrderNumber?: string;
      date?: string;
      totalCost?: number;
      vendorName?: string;
      description?: string;
    })[];
    excludeFromRequisitions?: boolean;
    operationsAccountStatus?: 'Added' | 'Removed';
    generatedHistory?: GeneratedDocumentRecord<RequestItem>[];
}

export interface RequestMergeOptions {
    paymentMade: boolean;
    supplierReceipt: boolean;
}

/**
 * Collects Payment Made to Supplier and Receipt / Invoice from Supplier documents
 * for a Request/Requisition, deduplicated by storage path.
 * Includes legacy `invoicePath` and `requestDocuments` under `supplierDocs` automatically.
 */
export function getRequestSupportingDocuments(req?: Partial<Request> | null): {
    paymentDocs: DocumentReference[];
    supplierDocs: DocumentReference[];
} {
    if (!req) return { paymentDocs: [], supplierDocs: [] };

    const seenPayment = new Set<string>();
    const paymentDocs: DocumentReference[] = [];
    (req.paymentMadeDocuments || []).forEach((docRef) => {
        const refObj = typeof docRef === 'string' ? { path: docRef, isPrivate: false } : docRef;
        if (!refObj?.path || seenPayment.has(refObj.path)) return;
        seenPayment.add(refObj.path);
        paymentDocs.push(refObj);
    });

    const seenSupplier = new Set<string>();
    const supplierDocs: DocumentReference[] = [];
    const pushSupplier = (docRef?: DocumentReference | string | null) => {
        if (!docRef) return;
        const refObj = typeof docRef === 'string' ? { path: docRef, isPrivate: false } : docRef;
        if (!refObj?.path || seenPayment.has(refObj.path) || seenSupplier.has(refObj.path)) return;
        seenSupplier.add(refObj.path);
        supplierDocs.push(refObj);
    };

    (req.supplierReceiptDocuments || []).forEach(pushSupplier);
    if (req.invoicePath) {
        pushSupplier({
            path: req.invoicePath,
            name: req.invoicePath.split('/').pop() || 'Supplier Invoice / Receipt',
            isPrivate: false,
            source: 'upload',
        });
    }
    (req.requestDocuments || []).forEach(pushSupplier);

    return { paymentDocs, supplierDocs };
}

export type GeneralJournalLedgerEntry = Request & {
  manualEntryCategory?: string;
  isDismissedFromAccounting?: boolean;
};


export type WorkshopStage = {
    id: string;
    name: string;
    order: number;
    businessId: string;
};

export type Complaint = {
    id: string;
    jobOrderId: string;
    customerId: string;
    customerName: string;
    subject: string;
    complaint: string;
    date: string;
    status: 'Open' | 'Resolved';
    businessId: string;
};

export type Reminder = {
    id: string;
    businessId: string;
    createdBy: string;
    assignedTo: string;
    message: string;
    dueDate: string;
    status: 'Pending' | 'Completed';
    relatedRequestId?: string;
    createdAt: string;
}

export type Task = {
    id: string;
    businessId: string;
    jobOrderId: string;
    createdBy: string;
    assignedToIds: string[];
    description: string;
    dueDate: string;
    status: 'Pending' | 'In Progress' | 'Completed' | 'Rejected';
    createdAt: string;
    startedAt?: string;
    completedAt?: string;
    statusUpdatedAt?: string;
};


export type BranchProduct = {
  id: string;
  branch_id: string;
  product_id: string;
  price: number;
  stock: number;
  businessId: string;
};

export type Shift = {
  id: string;
  userId: string;
  businessId: string;
  startTime: string;
  endTime: string | null;
  status: 'active' | 'closed' | 'temp-active';
  user?: User | null;
  branchId?: string | null;
  posDeviceId?: string | null;
};

export type AccessCode = {
  id: string;
  code: string;
  status: 'valid' | 'used' | 'expired';
  createdAt: string;
  expiresAt: string;
  businessId: string;
};

export type OperationsTransaction = {
  id: string;
  businessId: string;
  date: string;
  description: string;
  amount: number;
  type: 'Inflow' | 'Outflow';
  userId: string;
  currency?: string;
  exchangeRate?: number;
  originalAmount?: number;
};

export type FileManagerTab = {
    id: string;
    name: string;
    path: string;
};

export type Category = Database['public']['Tables']['categories']['Row'] & { businessId: string };
export type Product = Omit<Database['public']['Tables']['products']['Row'], 'price' | 'stock'> & { 
  businessId: string;
  branch_products: BranchProduct[];
};
export type User = Omit<Database['public']['Tables']['users']['Row'], 'permissions' | 'department'> & {
    permissions: AnyPermission[];
    department: string;
    portfolio?: string | null;
    signatureUrl?: string | null;
    password?: string;
    businessId: string;
    temp_access_given?: boolean;
    isSuperAdmin?: boolean;
    allowedPages?: string[];
    pageOverrides?: Record<string, boolean>;
    customPermissions?: boolean;
    canViewAmounts?: boolean;
}
export type Customer = {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  contactPerson?: string | null;
  companyCode?: string | null;
  defaultBankAccountId?: string | null;
  defaultBankAccountIds?: string[] | null;
  businessId: string;
  created_at: string;
};
export type Supplier = {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  contactPerson?: string | null;
  vendorCode?: string | null;
  businessId: string;
  created_at: string;
};

export type Sale = Omit<Database['public']['Tables']['sales']['Row'], 'items' | 'payment_methods'> & {
  items: SaleItem[];
  payment_methods: string[];
  customers: Customer | null;
  users: User | null;
  pos_devices: { branch_id: string } | null;
  businessId: string;
  fulfillment_status?: 'Unfulfilled' | 'Pending' | 'Fulfilled';
  branchName?: string;
  deviceName?: string;
  employeeName?: string | null;
  pdf_url?: string | null;
};
export type Reservation = Omit<Database['public']['Tables']['reservations']['Row'], 'id'> & {
  id?: string;
  products: { name: string | null; price: number | null; } | null;
  sale_id: string | null;
  businessId: string;
};
export type Debt = {
  id: string;
  sale_id: string;
  customer_id: string | null;
  amount: number;
  status: 'Paid' | 'Unpaid';
  created_at: string;
  sales: Sale | null;
  customers: Customer | null;
  businessId: string;
};
export type OpenTicket = Database['public']['Tables']['open_tickets']['Row'] & {
  id: string; // Ensure id is always present
  users: { name: string | null } | null;
  customers: { name: string | null } | null;
  businessId: string;
  fulfillment_status?: 'Unfulfilled' | 'Pending' | 'Fulfilled';
};
export type PosDeviceType = Database['public']['Tables']['pos_devices']['Row'] & { 
  businessId: string;
  in_use_by_shift_id: string | null;
};
export type PaymentType = Database['public']['Tables']['payment_types']['Row'] & { businessId: string };

export type PrinterType = {
    id: string;
    name: string;
    connection_type: 'Network' | 'Bluetooth' | 'Cable';
    ip_address?: string | null;
    pos_device_id: string;
    businessId: string;
};

export type ReceiptSettings = {
  header: string;
  footer: string;
  emailedLogo: string | null;
  printedLogo: string | null;
  showCustomerInfo: boolean;
  showComments: boolean;
  language: string;
};

export type FeatureSettings = Record<string, boolean>;

export type SuperAdminSettings = {
    trialPeriodDays: number;
}

export type BusinessSettings = {
    featureSettings: FeatureSettings;
    receiptSettings: Record<string, ReceiptSettings>;
    currency: string;
    exchangeRates?: Record<string, number>;
    workshopSettings?: {
        pageTitle?: string;
    };
    fileManagerTabs?: FileManagerTab[];
};

export type Tax = {
    id: string;
    name: string;
    rate: number;
    is_default: boolean;
    type: 'Included' | 'Added';
    businessId: string;
};

export type SaleItem = {
  id: string;
  name: string;
  quantity: number;
  price: number;
  fulfilled_quantity?: number;
}

export type Department = {
  id: string;
  name: string;
  permissions: AnyPermission[];
  businessId: string;
  allowedPages?: string[];
  created_at?: string;
  canViewAmounts?: boolean;
};

export type UserDepartment = "Owner" | "Administrator" | "Accountant" | "Storekeeper" | "Workshop Manager" | "Staff" | "Manager" | string;

export type VoidedLog = {
  id: string;
  type: 'ticket' | 'item' | 'receipt' | 'reservation';
  voided_by_employee_id: string;
  created_at: string; // This is the date of the void action
  data: Partial<Sale & OpenTicket & {
    ticket_name?: string;
    item_name?: string;
    quantity?: number;
    price?: number;
    ticket_total?: number;
    customer_name?: string | null;
    receipt_id?: string;
    order_number?: number;
    receipt_total?: number;
    reservation_check_out?: string;
    branchName?: string;
    deviceName?: string;
  }>;
  users: { name: string | null } | null;
  businessId: string;
};

export type Attachment = {
  name: string;
  url: string;
  contentType?: string;
};


// SUPABASE TYPE DEFINITIONS
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          address: string | null
          businessId: string
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          address?: string | null
          businessId: string
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          address?: string | null
          businessId: string
        }
        Relationships: []
      }
      open_tickets: {
        Row: {
          id: string
          created_at: string | null
          employee_id: string | null
          customer_id: string | null
          items: Json
          total: number
          notes: string | null
          order_number: number | null
        }
        Insert: {
          id?: string
          created_at?: string | null
          employee_id?: string | null
          customer_id?: string | null
          items: Json
          total: number
          notes?: string | null
          order_number?: number | null
        }
        Update: {
          id?: string
          created_at?: string | null
          employee_id?: string | null
          customer_id?: string | null
          items?: Json
          total?: number
          notes?: string | null
          order_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "open_tickets_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_tickets_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      payment_types: {
        Row: {
            id: string
            name: string
            type: 'Cash' | 'Card' | 'Credit' | 'Other'
        }
        Insert: {
            id: string
            name: string
            type: 'Cash' | 'Card' | 'Credit' | 'Other'
        }
        Update: {
            id?: string
            name?: string
            type?: 'Cash' | 'Card' | 'Credit' | 'Other'
        }
        Relationships: []
      }
      pos_devices: {
        Row: {
          id: string
          name: string
        }
        Insert: {
          id: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          category_id: string | null
          created_at: string | null
          id: string
          image_url: string | null
          name: string
          price: number
          stock: number
          status: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          name: string
          price: number
          stock: number
          status?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          name?: string
          price?: number
          stock?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          }
        ]
      }
      reservations: {
        Row: {
          check_in: string
          check_out: string
          created_at: string | null
          guest_name: string
          id: string
          product_id: string | null
          status: string
          sale_id: string | null
        }
        Insert: {
          check_in: string
          check_out: string
          created_at?: string | null
          guest_name: string
          id?: string
          product_id?: string | null
          status: string
          sale_id?: string | null
        }
        Update: {
          check_in?: string
          check_out?: string
          created_at?: string | null
          guest_name?: string
          id?: string
          product_id?: string | null
          status?: string
          sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          }
        ]
      }
      sales: {
        Row: {
          created_at: string | null
          customer_id: string | null
          employee_id: string | null
          id: string
          items: Json
          order_number: number
          payment_methods: Json
          status: string
          total: number
          pos_device_id: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id?: string | null
          employee_id?: string | null
          id?: string
          items: Json
          order_number?: number
          payment_methods: Json
          status: string
          total: number
          pos_device_id?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string | null
          employee_id?: string | null
          id?: string
          items?: Json
          order_number?: number
          payment_methods?: Json
          status?: string
          total?: number
          pos_device_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_pos_device"
            columns: ["pos_device_id"]
            isOneToOne: false
            referencedRelation: "pos_devices"
            referencedColumns: ["id"]
          }
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string
          id: string
          name: string
          permissions: Json | null
          department: string
          password?: string | null,
          temp_access_given?: boolean | null,
          isSuperAdmin?: boolean | null,
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          id: string
          name: string
          permissions?: Json | null
          department: string
          password?: string | null,
          temp_access_given?: boolean | null,
          isSuperAdmin?: boolean | null,
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          id?: string
          name?: string
          permissions?: Json | null
          department?: string
          password?: string | null,
          temp_access_given?: boolean | null,
          isSuperAdmin?: boolean | null,
        }
        Relationships: [
          {
            foreignKeyName: "users_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Tables<
  PublicTableNameOrOptions extends
    | keyof (Database["public"]["Tables"] & Database["public"]["Views"])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
        Database[PublicTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
      Database[PublicTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (Database["public"]["Tables"] &
      Database["public"]["Views"])
  ? (Database["public"]["Tables"] &
      Database["public"]["Views"])[PublicTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof Database["public"]["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof Database["public"]["Tables"]
  ? Database["public"]["Tables"][PublicTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof Database["public"]["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof Database["public"]["Tables"]
  ? Database["public"]["Tables"][PublicTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  PublicEnumNameOrOptions extends
    | keyof Database["public"]["Enums"]
    | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = any;

export type ContractStatus = 'Active' | 'Pending' | 'Expiring Soon' | 'Expired' | 'Terminated';

export type Contract = {
  id: string;
  businessId: string;
  contractNumber: string;
  title: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  startDate: string;
  endDate: string;
  durationValue?: number;
  durationUnit?: 'Days' | 'Weeks' | 'Months' | 'Years';
  contractValue?: number;
  status: ContractStatus;
  description?: string;
  documentUrl?: string;
  documentPath?: string;
  documentName?: string;
  documentType?: string;
  documentSize?: number;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
};

