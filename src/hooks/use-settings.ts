
"use client";

import { createContext, useContext, useState, ReactNode, createElement, useEffect, useCallback, useRef } from 'react';
import { collection, onSnapshot, doc, getDoc, writeBatch, where, query, getDocs, addDoc, updateDoc, deleteDoc, setDoc, limit, orderBy } from "firebase/firestore";
import type { AnyPermission } from "@/lib/permissions";
import type { User, BranchType, PosDeviceType, Department as Role, PrinterType, ReceiptSettings, Tax, Sale, Debt, Reservation, Category, Product, OpenTicket, VoidedLog, UserDepartment, SaleItem, Shift, AccessCode, OfflineAction, JobOrder, Customer, InventoryItem, Request, InventoryCategory, WorkshopStage, BusinessSettings, Business, Complaint, Reminder, Supplier, PaymentType, RequestItem, SubscriptionRequest, CertificateStatusOption, Task, Note, ExpenseCategory, GeneralJournalLedgerEntry, AssetReport, ChatMessage, Group, OperationsTransaction, FileManagerTab, FeatureSettings } from "@/lib/types";
import { teamManagementPermissions, pageAccessPermissions, fileManagementPermissions, settingsPermissions, inventoryPermissions } from "@/lib/permissions";
import { seedDatabaseWithMockData } from "@/lib/mock-data";
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, Unsubscribe } from "firebase/auth";
import { useOnlineStatus } from './use-online-status';
import { uploadFile, getPublicUrl as getStoragePublicUrl } from '@/lib/firebase-storage';
import { useToast } from './use-toast';
import { archiveAndSoftDelete } from '@/lib/deleted-log-utils';
import { revertRequestInventoryImpact } from '@/lib/inventory-reversal-utils';
import { DEFAULT_EXCHANGE_RATES } from '@/lib/currency';

export type { FeatureSettings, BranchType, PosDeviceType, PrinterType, ReceiptSettings, PaymentType, Tax, Role as Department, UserDepartment, CertificateStatusOption, User, AccessCode, WorkshopStage, BankAccount, Business, SubscriptionRequest } from '@/lib/types';

// --- Context and Provider ---

type MovingItem = RequestItem & {
    inventoryCategoryId?: string;
    imageFile?: File | null;
    invoiceFile?: File | null;
    waybillFile?: File | null;
};

type PlatformSettings = {
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
    trialPeriod?: number;
    featurePrices?: Record<string, number>;
    superAdminCurrency?: string;
    exchangeRates?: Record<string, number>;
}

type SettingsContextType = {
    // Zoom states and functions
    zoomLevel: number;
    modalZoomLevel: number;
    zoomIn: () => void;
    zoomOut: () => void;
    resetZoom: () => void;
    modalZoomIn: () => void;
    modalZoomOut: () => void;
    resetModalZoom: () => void;

    // Data states
    platformSettings: PlatformSettings;
    featureSettings: FeatureSettings;
    featurePrices: Record<string, number>; // New state for prices
    businessProfile: Business | null;
    allBusinesses: Business[]; // For super admin
    subscriptionRequests: SubscriptionRequest[]; // For super admin
    posDevices: PosDeviceType[];
    printers: PrinterType[];
    workshopStages: WorkshopStage[];
    receiptSettings: Record<string, ReceiptSettings>;
    paymentTypes: PaymentType[];
    taxes: Tax[];
    departments: Role[];
    users: User[];
    groups: Group[];
    products: Product[];
    inventory: InventoryItem[];
    inventoryItems: InventoryItem[];
    inventoryCategories: InventoryCategory[];
    rawMaterialCategories: InventoryCategory[];
    expenseCategories: ExpenseCategory[];
    requests: Request[];
    generalJournalLedgerEntries: GeneralJournalLedgerEntry[];
    customers: Customer[];
    suppliers: Supplier[];
    jobOrders: JobOrder[];
    complaints: Complaint[];
    reminders: Reminder[];
    tasks: Task[];
    notes: Note[];
    assetReports: AssetReport[];
    operationsTransactions: OperationsTransaction[];
    sales: Sale[];
    reservations: Reservation[];
    debts: Debt[];
    voidedLogs: VoidedLog[];
    openTickets: OpenTicket[];
    shifts: Shift[];
    accessCodes: AccessCode[];
    workshopSettings: BusinessSettings['workshopSettings'];
    fileManagerTabs: FileManagerTab[];
    unreadChatCount: number;
    dashboardNotificationCount: number;
    workflowNotificationCount: number;
    complaintsNotificationCount: number;
    outOfStockCount: number;
    issuanceNotificationCount: number;
    fileManagerNotificationCount: number;
    operationsAccountNotificationCount: number;
    accountantWorkflowNotificationCount: number;
    jobOrdersNotificationCount: number;
    tasksNotificationCount: number;
    requestsNotificationCount: number;
    requisitionsNotificationCount: number;
    assetInspectionNotificationCount: number;
    dailyLogsNotificationCount: number;
    
    // Data setters (now write to DB)
    setPlatformSettings: React.Dispatch<React.SetStateAction<PlatformSettings>>;
    setNotes: (value: React.SetStateAction<Note[]>) => void;
    setFeatureSettings: (value: React.SetStateAction<FeatureSettings>) => void;
    updateBusinessProfile: (data: Partial<Business>) => Promise<void>;
    submitSubscriptionRequest: (requestData: Omit<SubscriptionRequest, 'id' | 'businessName' | 'status' | 'date'>, proofOfPayment: File) => Promise<void>;
    setWorkshopSettings: (value: React.SetStateAction<BusinessSettings['workshopSettings']>) => void;
    setFileManagerTabs: (value: React.SetStateAction<FileManagerTab[]>) => void;
    addPosDevice: (device: Omit<PosDeviceType, 'id' | 'in_use_by_shift_id' | 'businessId'>) => Promise<void>;
    updatePosDevice: (id: string, device: Partial<PosDeviceType>) => Promise<void>;
    deletePosDevice: (id: string) => Promise<void>;
    addWorkshopStage: (stage: Omit<WorkshopStage, 'id' | 'businessId'>) => Promise<void>;
    updateWorkshopStage: (id: string, stage: Partial<WorkshopStage>) => Promise<void>;
    deleteWorkshopStage: (id: string) => Promise<boolean>;
    addCertificateStatusOption: (option: Omit<CertificateStatusOption, 'id'>) => Promise<void>;
    updateCertificateStatusOption: (id: string, option: Partial<CertificateStatusOption>) => Promise<void>;
    deleteCertificateStatusOption: (id: string) => Promise<void>;
    setReceiptSettings: (value: React.SetStateAction<Record<string, ReceiptSettings>>) => void;
    addPaymentType: (pt: Omit<PaymentType, 'id' | 'businessId'>) => Promise<void>;
    updatePaymentType: (id: string, pt: Partial<PaymentType>) => Promise<void>;
    deletePaymentType: (id: string) => Promise<void>;
    addTax: (tax: Omit<Tax, 'id' | 'businessId'>) => Promise<void>;
    updateTax: (id: string, tax: Partial<Tax>) => Promise<void>;
    deleteTax: (id: string) => Promise<void>;
    addCustomer: (customer: Omit<Customer, 'id' | 'businessId' | 'created_at'>) => Promise<void>;
    updateCustomer: (id: string, customer: Partial<Omit<Customer, 'id' | 'businessId' | 'created_at'>>) => Promise<void>;
    deleteCustomer: (id: string) => Promise<void>;
    addSupplier: (supplier: Omit<Supplier, 'id' | 'businessId' | 'created_at'>) => Promise<void>;
    updateSupplier: (id: string, supplier: Partial<Omit<Supplier, 'id' | 'businessId' | 'created_at'>>) => Promise<void>;
    deleteSupplier: (id: string) => Promise<void>;
    addInventoryItem: (item: Omit<InventoryItem, 'id' | 'businessId'>, id?: string) => Promise<void>;
    updateInventoryItem: (id: string, data: Partial<InventoryItem>) => Promise<void>;
    addInventoryCategory: (category: Omit<InventoryCategory, 'id' | 'businessId'>) => Promise<void>;
    updateInventoryCategory: (id: string, category: Partial<InventoryCategory>) => Promise<void>;
    deleteInventoryCategory: (id: string) => Promise<boolean>;
    addExpenseCategory: (category: Omit<ExpenseCategory, 'id' | 'businessId'>) => Promise<any>;
    updateExpenseCategory: (id: string, category: Partial<ExpenseCategory>) => Promise<void>;
    deleteExpenseCategory: (id: string) => Promise<boolean>;
    addRequest: (request: Omit<Request, 'id' | 'businessId'>) => Promise<void>;
    updateRequest: (id: string, request: Partial<Request>) => Promise<void>;
    deleteRequest: (requestId: string) => Promise<void>;
    addGeneralJournalLedgerEntry: (entry: Omit<GeneralJournalLedgerEntry, 'id' | 'businessId'>) => Promise<void>;
    updateGeneralJournalLedgerEntry: (id: string, entry: Partial<GeneralJournalLedgerEntry>) => Promise<void>;
    deleteGeneralJournalLedgerEntry: (id: string) => Promise<void>;
    addGroup: (group: Omit<Group, 'id' | 'businessId'>) => Promise<void>;
    addJobOrder: (jobOrder: Omit<JobOrder, 'id' | 'businessId'>) => Promise<void>;
    updateJobOrder: (id: string, jobOrder: Partial<JobOrder>) => Promise<void>;
    deleteJobOrder: (id: string) => Promise<void>;
    addOperationsTransaction: (transaction: Omit<OperationsTransaction, 'id' | 'businessId'>) => Promise<void>;
    deleteOperationsTransaction: (id: string) => Promise<void>;
    moveRequisitionToInventory: (requisition: Request, items: MovingItem[]) => Promise<void>;
    addComplaint: (complaint: Omit<Complaint, 'id' | 'businessId'>) => Promise<void>;
    updateComplaint: (id: string, complaint: Partial<Complaint>) => Promise<void>;
    deleteComplaint: (id: string) => Promise<void>;
    addReminder: (reminder: Omit<Reminder, 'id' | 'businessId'>) => Promise<void>;
    updateReminder: (id: string, reminder: Partial<Reminder>) => Promise<void>;
    deleteReminder: (id: string) => Promise<void>;
    addTask: (task: Omit<Task, 'id' | 'businessId'>) => Promise<void>;
    updateTask: (id: string, task: Partial<Task>) => Promise<void>;
    deleteTask: (id: string) => Promise<void>;
    addNote: (note: Omit<Note, 'id' | 'businessId' | 'userId'>) => Promise<void>;
    deleteNote: (id: string) => Promise<void>;
    addAssetReport: (report: Omit<AssetReport, 'id' | 'businessId'>) => Promise<any>;
    updateAssetReport: (id: string, report: Partial<AssetReport>) => Promise<void>;
    deleteAssetReport: (id: string) => Promise<void>;
    generateAccessCode: () => Promise<AccessCode | null>;
    validateAndUseAccessCode: (code: string) => Promise<boolean>;
    updateUserTempAccess: (userId: string, hasAccess: boolean) => Promise<void>;
    getPublicUrl: (businessId: string, path: string) => Promise<string>;
    
    // Auth and session state
    loggedInUser: User | null;
    loadingUser: boolean;
    logout: () => void;
    
    selectedBranch: BranchType | null;
    setSelectedBranch: React.Dispatch<React.SetStateAction<BranchType | null>>;
    selectedDevice: PosDeviceType | null;
    setSelectedDevice: React.Dispatch<React.SetStateAction<PosDeviceType | null>>;
    ownerSelectedBranch: BranchType | null;
    setOwnerSelectedBranch: React.Dispatch<React.SetStateAction<BranchType | null>>;
    currency: string;
    setCurrency: (value: React.SetStateAction<string>) => void;
    exchangeRates: Record<string, number>;
    setExchangeRates: (value: React.SetStateAction<Record<string, number>>) => void;
    getPermissionsForDepartment: (department: string) => AnyPermission[];

    // Cross-page state
    debtToSettle: Sale | null;
    setDebtToSettle: React.Dispatch<React.SetStateAction<Sale | null>>;
    printableData: any | null;
    setPrintableData: React.Dispatch<React.SetStateAction<any | null>>;
    isPrintModalOpen: boolean;
    setIsPrintModalOpen: React.Dispatch<React.SetStateAction<boolean>>;


    // Direct state setters for complex pages
    setProducts: (value: React.SetStateAction<Product[]>) => void;
    setInventory: (value: React.SetStateAction<InventoryItem[]>) => void;
    setRequests: (value: React.SetStateAction<Request[]>) => void;
    setGeneralJournalLedgerEntries: (value: React.SetStateAction<GeneralJournalLedgerEntry[]>) => void;
    setCustomers: (value: React.SetStateAction<Customer[]>) => void;
    setJobOrders: React.Dispatch<React.SetStateAction<JobOrder[]>>;
    setSales: (value: React.SetStateAction<Sale[]>) => void;
    setReservations: (value: React.SetStateAction<Reservation[]>) => void;
    setOpenTickets: (value: React.SetStateAction<OpenTicket[]>) => void;
    setVoidedLogs: (value: React.SetStateAction<VoidedLog[]>) => void;
    setDebts: (value: React.SetStateAction<Debt[]>) => void;
    setDepartments: (value: React.SetStateAction<Role[]>) => void;
    setUsers: (value: React.SetStateAction<User[]>) => void;
    setAllBusinesses: React.Dispatch<React.SetStateAction<Business[]>>;
    setSubscriptionRequests: React.Dispatch<React.SetStateAction<SubscriptionRequest[]>>;

    // Voiding and ticket logic
    voidSale: (saleId: string, voidedByEmployeeId: string) => Promise<void>;
    reactivateShift: (shiftId: string, userId: string) => Promise<void>;
    closeShift: (shiftId: string) => Promise<void>;
    deleteProduct: (productId: string) => Promise<void>;
    deleteVoidedLog: (logId: string) => Promise<void>;
    restoreVoidedLog: (log: VoidedLog) => Promise<void>;
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

function useLocalStorage<T>(key: string, defaultValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
    const [value, setValue] = useState<T>(() => {
        if (typeof window === 'undefined') return defaultValue;
        try {
            const item = window.localStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.error("Error parsing localStorage key \"" + key + "\":", error);
            return defaultValue;
        }
    });

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(key, JSON.stringify(value));
        }
    }, [key, value]);

    return [value, setValue];
}

export function SettingsProvider({ children }: { children: ReactNode }) {
    const { toast } = useToast();
    // Zoom state
    const [zoomLevel, setZoomLevel] = useState(1);
    const [modalZoomLevel, setModalZoomLevel] = useState(1);

    const zoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 2));
    const zoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.5));
    const resetZoom = () => setZoomLevel(1);
    
    const modalZoomIn = () => setModalZoomLevel(prev => Math.min(prev + 0.1, 2));
    const modalZoomOut = () => setModalZoomLevel(prev => Math.max(prev - 0.1, 0.5));
    const resetModalZoom = () => setModalZoomLevel(1);

    // States for data fetched from Firestore
    const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({});
    const [featureSettings, setFeatureSettingsState] = useState<FeatureSettings>({});
    const [featurePrices, setFeaturePricesState] = useState<Record<string, number>>({});
    const [businessProfile, setBusinessProfile] = useState<Business | null>(null);
    const [allBusinesses, setAllBusinesses] = useState<Business[]>([]); // For super admin
    const [subscriptionRequests, setSubscriptionRequests] = useState<SubscriptionRequest[]>([]); // For super admin
    const [posDevices, setPosDevices] = useState<PosDeviceType[]>([]);
    const [printers, setPrintersState] = useState<PrinterType[]>([]);
    const [workshopStages, setWorkshopStagesState] = useState<WorkshopStage[]>([]);
    const [receiptSettings, setReceiptSettingsState] = useState<Record<string, ReceiptSettings>>({});
    const [paymentTypes, setPaymentTypesState] = useState<PaymentType[]>([]);
    const [taxes, setTaxesState] = useState<Tax[]>([]);
    const [users, setUsersState] = useState<User[]>([]);
    const [departments, setDepartmentsState] = useState<Role[]>([]);
    const [groups, setGroupsState] = useState<Group[]>([]);
    const [products, setProductsState] = useState<Product[]>([]);
    const [inventory, setInventoryState] = useState<InventoryItem[]>([]);
    const [inventoryCategories, setInventoryCategoriesState] = useState<InventoryCategory[]>([]);
    const [expenseCategories, setExpenseCategoriesState] = useState<ExpenseCategory[]>([]);
    const [requests, setRequestsState] = useState<Request[]>([]);
    const [generalJournalLedgerEntries, setGeneralJournalLedgerEntriesState] = useState<GeneralJournalLedgerEntry[]>([]);
    const [customers, setCustomersState] = useState<Customer[]>([]);
    const [suppliers, setSuppliersState] = useState<Supplier[]>([]);
    const [jobOrders, setJobOrdersState] = useState<JobOrder[]>([]);
    const [complaints, setComplaintsState] = useState<Complaint[]>([]);
    const [reminders, setRemindersState] = useState<Reminder[]>([]);
    const [tasks, setTasksState] = useState<Task[]>([]);
    const [notes, setNotesState] = useState<Note[]>([]);
    const [assetReports, setAssetReportsState] = useState<AssetReport[]>([]);
    const [operationsTransactions, setOperationsTransactionsState] = useState<OperationsTransaction[]>([]);
    const [sales, setSalesState] = useState<Sale[]>([]);
    const [reservations, setReservationsState] = useState<Reservation[]>([]);
    const [debts, setDebtsState] = useState<Debt[]>([]);
    const [voidedLogs, setVoidedLogsState] = useState<VoidedLog[]>([]);
    const [openTickets, setOpenTicketsState] = useState<OpenTicket[]>([]);
    const [shifts, setShiftsState] = useState<Shift[]>([]);
    const [currency, setCurrencyState] = useState<string>('NGN');
    const [exchangeRates, setExchangeRatesState] = useState<Record<string, number>>(DEFAULT_EXCHANGE_RATES);
    const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
    const [workshopSettings, setWorkshopSettingsState] = useState<BusinessSettings['workshopSettings']>({ pageTitle: 'WorkFlow' });
    const [fileManagerTabs, setFileManagerTabsState] = useState<FileManagerTab[]>([]);
    const [unreadChatCount, setUnreadChatCount] = useState(0);
    const [dashboardNotificationCount, setDashboardNotificationCount] = useState(0);
    const [workflowNotificationCount, setWorkflowNotificationCount] = useState(0);
    const [complaintsNotificationCount, setComplaintsNotificationCount] = useState(0);
    const [outOfStockCount, setOutOfStockCount] = useState(0);
    const [issuanceNotificationCount, setIssuanceNotificationCount] = useState(0);
    const [fileManagerNotificationCount, setFileManagerNotificationCount] = useState(0);
    const [operationsAccountNotificationCount, setOperationsAccountNotificationCount] = useState(0);
    const [accountantWorkflowNotificationCount, setAccountantWorkflowNotificationCount] = useState(0);
    const [jobOrdersNotificationCount, setJobOrdersNotificationCount] = useState(0);
    const [tasksNotificationCount, setTasksNotificationCount] = useState(0);
    const [requestsNotificationCount, setRequestsNotificationCount] = useState(0);
    const [requisitionsNotificationCount, setRequisitionsNotificationCount] = useState(0);
    const [assetInspectionNotificationCount, setAssetInspectionNotificationCount] = useState(0);
    const [dailyLogsNotificationCount, setDailyLogsNotificationCount] = useState(0);
    
    const [loggedInUser, setLoggedInUser] = useState<User | null>(null);
    const [loadingUser, setLoadingUser] = useState(true);
    
    // Local session state
    const [selectedBranch, setSelectedBranch] = useLocalStorage<BranchType | null>('selectedBranch', null);
    const [selectedDevice, setSelectedDevice] = useLocalStorage<PosDeviceType | null>('selectedDevice', null);
    const [ownerSelectedBranch, setOwnerSelectedBranch] = useLocalStorage<BranchType | null>('ownerSelectedBranch', null);
    const [debtToSettle, setDebtToSettle] = useLocalStorage<Sale | null>('debtToSettle', null);
    const [pendingActions, setPendingActions] = useLocalStorage<OfflineAction[]>('pendingActions', []);
    
    // Note: printableData is NOT persisted to localStorage, it's just for passing data to the new tab.
    const [printableData, setPrintableData] = useState<any | null>(null);
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

    
    const router = useRouter();
    const isOnline = useOnlineStatus();


    const fetchAndSetUser = useCallback(async (uid: string) => {
        setLoadingUser(true);
        const maxRetries = 5;
        const retryDelay = 500; // ms

        for (let i = 0; i < maxRetries; i++) {
            try {
                const userDocRef = doc(db, "users", uid);
                const userDoc = await getDoc(userDocRef);

                if (userDoc.exists()) {
                    const userProfile = { id: userDoc.id, ...userDoc.data() } as User;

                    if (userProfile.temp_access_given && userProfile.businessId) {
                        const departmentsQuery = query(collection(db, "departments"), where("businessId", "==", userProfile.businessId), where("name", "==", "Administrator"));
                        const querySnapshot = await getDocs(departmentsQuery);
                        if (!querySnapshot.empty) {
                            const adminRole = querySnapshot.docs[0].data() as Role;
                            userProfile.permissions = adminRole.permissions;
                            userProfile.canViewAmounts = true;
                        }
                    } else if (userProfile.businessId && userProfile.department) {
                        const deptQuery = query(collection(db, "departments"), where("businessId", "==", userProfile.businessId), where("name", "==", userProfile.department));
                        const deptSnap = await getDocs(deptQuery);
                        if (!deptSnap.empty) {
                            const roleData = deptSnap.docs[0].data() as Role;
                            if (roleData.canViewAmounts !== undefined) {
                                userProfile.canViewAmounts = roleData.canViewAmounts;
                            }
                            if (roleData.allowedPages && roleData.allowedPages.length > 0) {
                                userProfile.allowedPages = roleData.allowedPages;
                            }
                            if (roleData.permissions) {
                                userProfile.permissions = roleData.permissions;
                            }
                        }
                    }

                    setLoggedInUser(userProfile);
                    setLoadingUser(false);
                    return userProfile;
                } else {
                    // If the document doesn't exist, wait and retry.
                    // This handles the race condition during sign-up.
                    if (i < maxRetries - 1) {
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                        continue;
                    } else {
                        // After all retries, if still not found, then it's a real issue.
                        console.error("User profile not found in database for UID:", uid);
                        setLoadingUser(false);
                        logout();
                        return null;
                    }
                }
            } catch (error) {
                console.error("Error fetching user profile:", error);
                setLoadingUser(false);
                logout();
                return null;
            }
        }
        return null;
    }, []);

    // Effect to process pending actions when coming online
    useEffect(() => {
        const processQueue = async () => {
            if (isOnline && pendingActions.length > 0) {
                console.log(`Processing ${pendingActions.length} pending offline actions...`);
                const batch = writeBatch(db);
                pendingActions.forEach(action => {
                    const docRef = doc(db, action.collection, action.id);
                    if (action.type === 'delete') {
                        batch.delete(docRef);
                    } else if (action.type === 'restore' && action.collection === 'voided_logs') {
                        const restoredSale = action.payload as Sale;
                        batch.set(doc(db, 'sales', restoredSale.id), restoredSale);
                        batch.delete(doc(db, 'voided_logs', action.id));
                    }
                });

                try {
                    await batch.commit();
                    console.log("Successfully synced pending actions.");
                    setPendingActions([]); // Clear the queue
                } catch (error) {
                    console.error("Error processing pending actions:", error);
                }
            }
        };
        processQueue();
    }, [isOnline, pendingActions, setPendingActions]);
    
    useEffect(() => {
        if (!loggedInUser) {
            setDashboardNotificationCount(0);
            setWorkflowNotificationCount(0);
            setComplaintsNotificationCount(0);
            setOutOfStockCount(0);
            setIssuanceNotificationCount(0);
            setFileManagerNotificationCount(0);
            setOperationsAccountNotificationCount(0);
            setAccountantWorkflowNotificationCount(0);
            setJobOrdersNotificationCount(0);
            setTasksNotificationCount(0);
            setRequestsNotificationCount(0);
            setRequisitionsNotificationCount(0);
            setAssetInspectionNotificationCount(0);
            setDailyLogsNotificationCount(0);
            return;
        }

        // 1. Dashboard Count (Pending approvals & reviews assigned to user)
        const assignedRequests = requests.filter(req => {
            const currentLevel = req.currentApprovalLevel ?? 0;
            const approvalHierarchy = req.approvalHierarchy || [];
            const requiredApprovers = approvalHierarchy.length > currentLevel 
                ? approvalHierarchy[currentLevel].userIds 
                : req.assignedToIds || [];
            return requiredApprovers.includes(loggedInUser.id) && (req.status === 'Pending' || req.status === 'For Review');
        });
        
        const pendingAssetReports = assetReports.filter(rep => 
            rep.assignedToIds?.includes(loggedInUser.id) && rep.status === 'Pending'
        );
        const submittedForReview = assetReports.filter(rep => 
            rep.requestedBy === loggedInUser.id && rep.status === 'Submitted'
        );

        const assignedJobOrders = jobOrders.filter(jo => {
            return Array.isArray(jo.assignedToIds) &&
                jo.assignedToIds.includes(loggedInUser.id) &&
                jo.workflowStage !== 'approved' &&
                jo.workflowStage !== 'cancelled';
        });

        setDashboardNotificationCount(assignedRequests.length + assignedJobOrders.length + pendingAssetReports.length + submittedForReview.length);

        // 2. Workshop Count (In-progress jobs in the workshop, excluding non-rentals already 100% delivered to customer)
        const inProgressJobs = jobOrders.filter(jo => {
            if (jo.status !== 'In Progress') return false;
            if (jo.type !== 'Rental') {
                const items = jo.items || [];
                const allDeliveredToCustomer = items.length > 0 && items.every(i => {
                    const qty = Math.max(1, i.quantity || 1);
                    const rawDelivered = i.waybilledQuantity ?? (i.waybilled ? qty : 0);
                    const hasPartnerOnly = (jo.movements || []).some(m => m.type === 'Partner') && !(jo.movements || []).some(m => m.type === 'Customer');
                    return !hasPartnerOnly && rawDelivered >= qty;
                });
                if (allDeliveredToCustomer) return false;
            }
            return true;
        });
        setWorkflowNotificationCount(inProgressJobs.length);

        // 3. Complaints Count (Open customer complaints)
        const openComplaints = complaints.filter(c => c.status === 'Open');
        setComplaintsNotificationCount(openComplaints.length);
        
        // 4. Out of Stock Count (Inventory items with 0 or negative quantity)
        const outOfStockItemsCount = inventory.filter(item => item.quantity <= 0).length;
        setOutOfStockCount(outOfStockItemsCount);

        // 5. Stock In & Out (Issuance) Count
        const isForStockReq = (r: Request) =>
            r.requestAssociation === 'FOR_STOCK' ||
            (!r.requestAssociation && (r.jobOrderId === 'FOR_STOCK' || Boolean(r.isPurchaseForStock)));

        const isFromStockReq = (r: Request) => {
            if (isForStockReq(r)) return false;
            return (
                r.requestAssociation === 'FROM_STOCK' ||
                r.jobOrderId === 'FROM_STOCK' ||
                Boolean(r.isStockRequisition) ||
                Boolean(r.isMovedFromStock) ||
                (!r.requestAssociation && Boolean(r.items && r.items.length > 0 && r.items.some(i => Boolean(i.inventoryItemId))))
            );
        };

        const pendingIssuances = requests.filter(r => {
            if (r.isRemovedFromStockDesk || r.status === 'Rejected') return false;
            if (isForStockReq(r)) {
                return !r.isMovedToInventory && r.status !== 'Completed' && (r.status === 'Pending' || r.status === 'For Review' || r.status === 'Approved');
            }
            if (isFromStockReq(r)) {
                return r.status !== 'Completed' && (r.status === 'Pending' || r.status === 'For Review' || r.status === 'Approved');
            }
            return false;
        }).length;
        setIssuanceNotificationCount(pendingIssuances);

        // 6. File Manager Count: ALWAYS 0 (no notifications on File Manager as requested)
        setFileManagerNotificationCount(0);

        // 7. Operations Account Count (Completed requests that need ledger posting)
        const pendingAccountPostings = requests.filter(r => !r.excludeFromRequisitions && r.operationsAccountStatus === 'Added' && (r.status === 'Completed' || r.paymentStatus === 'Fully Paid')).length;
        setOperationsAccountNotificationCount(pendingAccountPostings);

        // 8. Asset Inspection (Situation Report) Count
        const pendingAssetInspection = assetReports.filter(r => r.status === 'Submitted' || r.status === 'Pending').length;
        setAssetInspectionNotificationCount(pendingAssetInspection);

        // 9. Accountant Workflow Desk Count (Alerts Follow-up: Invoices awaiting bank alert + Fast Requests awaiting approval)
        const deskAlertInvoices = jobOrders.filter(jo => Boolean(jo.isDeskItem) && !jo.isTreated && jo.paymentStatus !== "Fully Paid" && !(jo as any).isPaid).length;
        const deskAlertRequests = requests.filter(r => 
            (Boolean(r.isDeskItem) || (r.description || '').includes('[PENDING VERBAL APPROVAL]') || (r.description || '').includes('[FAST REQUEST FULFILLED]')) && 
            (r.status === 'Pending' || r.status === 'For Review') && 
            !r.isTreated
        ).length;
        setAccountantWorkflowNotificationCount(deskAlertInvoices + deskAlertRequests);

        // 10. Job Orders Count (Active / Uncompleted jobs)
        const activeJobsCount = jobOrders.filter(jo => jo.status === 'Not Started' || jo.status === 'In Progress').length;
        setJobOrdersNotificationCount(activeJobsCount);

        // 11. Tasks Count (Open tasks assigned to user or uncompleted for owner/admin)
        const pendingTasksCount = (tasks || []).filter(t => t.status !== 'Completed' && (
            (t.assignedToIds && t.assignedToIds.includes(loggedInUser.id)) ||
            loggedInUser.department === 'Owner' || 
            loggedInUser.department === 'Administrator' ||
            loggedInUser.department === 'Accountant' ||
            loggedInUser.isSuperAdmin
        )).length;
        setTasksNotificationCount(pendingTasksCount);

        // 12. Requests Count (Pending & For Review requests)
        const pendingRequestsList = requests.filter(r => !r.excludeFromRequisitions && (r.status === 'Pending' || r.status === 'For Review')).length;
        setRequestsNotificationCount(pendingRequestsList);

        // 13. Requisitions / Purchase Orders Count
        const pendingRequisitionsList = requests.filter(r => 
            !r.excludeFromRequisitions &&
            (r.status === 'Pending' || r.status === 'For Review') && 
            (Boolean(r.purchaseOrderNumber) || r.requestAssociation === 'FOR_STOCK' || r.requestAssociation === 'GENERAL_EXPENSE' || !r.requestAssociation)
        ).length;
        setRequisitionsNotificationCount(pendingRequisitionsList);
        
    }, [loggedInUser, requests, assetReports, jobOrders, complaints, inventory, tasks]);

    // 14. Quick Add / Daily Logs Count (Real-time listener for untreated logs)
    useEffect(() => {
        if (!loggedInUser?.businessId || loggedInUser.isSuperAdmin) {
            setDailyLogsNotificationCount(0);
            return;
        }

        const q = query(
            collection(db, "daily_logs"),
            where("businessId", "==", loggedInUser.businessId)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const untreated = snapshot.docs.filter(docSnap => !docSnap.data().isTreated).length;
            setDailyLogsNotificationCount(untreated);
        }, (err) => {
            console.error("Error listening to daily_logs count:", err);
        });

        return () => unsubscribe();
    }, [loggedInUser?.businessId, loggedInUser?.isSuperAdmin]);
    
    useEffect(() => {
        if (!loggedInUser || !loggedInUser.businessId || loggedInUser.isSuperAdmin) {
            setUnreadChatCount(0);
            return;
        }

        let individualUnread = new Set<string>();
        let groupUnread = new Set<string>();
        let groupListeners: Unsubscribe[] = [];

        const updateCount = () => {
            setUnreadChatCount(individualUnread.size + groupUnread.size);
        };

        const individualQuery = query(
            collection(db, 'chatMessages'),
            where('businessId', '==', loggedInUser.businessId),
            where('receiverId', '==', loggedInUser.id),
            where('isRead', '==', false)
        );
        
        const individualUnsub = onSnapshot(individualQuery, (snapshot) => {
            individualUnread = new Set(snapshot.docs.map(doc => doc.data().senderId));
            updateCount();
        });

        const myGroups = groups.filter(g => g.members.some(m => m.id === loggedInUser.id));

        groupListeners.forEach(unsub => unsub());
        groupListeners = [];

        myGroups.forEach(group => {
            const groupQuery = query(
                collection(db, 'chatMessages'),
                where('businessId', '==', loggedInUser.businessId!),
                where('groupId', '==', group.id),
            );

            const groupUnsub = onSnapshot(groupQuery, (snapshot) => {
                const isUnread = snapshot.docs.some(doc => {
                    const message = doc.data() as ChatMessage;
                    return message.senderId !== loggedInUser.id && !message.readBy?.[loggedInUser!.id];
                });

                if (isUnread) {
                    groupUnread.add(group.id);
                } else {
                    groupUnread.delete(group.id);
                }
                updateCount();
            });
            groupListeners.push(groupUnsub);
        });

        return () => {
            individualUnsub();
            groupListeners.forEach(unsub => unsub());
        };
    }, [loggedInUser, groups]);

    // Live-sync loggedInUser when role configurations (allowedPages, canViewAmounts, permissions) update
    useEffect(() => {
        if (!loggedInUser || !departments.length || loggedInUser.isSuperAdmin) return;
        const currentRole = departments.find(d => d.name === loggedInUser.department);
        if (currentRole) {
            setLoggedInUser(prev => {
                if (!prev) return null;
                let changed = false;
                const updated = { ...prev };
                if (currentRole.canViewAmounts !== undefined && prev.canViewAmounts !== currentRole.canViewAmounts) {
                    updated.canViewAmounts = currentRole.canViewAmounts;
                    changed = true;
                }
                if (currentRole.allowedPages && JSON.stringify(prev.allowedPages) !== JSON.stringify(currentRole.allowedPages)) {
                    updated.allowedPages = currentRole.allowedPages;
                    changed = true;
                }
                if (currentRole.permissions && JSON.stringify(prev.permissions) !== JSON.stringify(currentRole.permissions)) {
                    updated.permissions = currentRole.permissions;
                    changed = true;
                }
                return changed ? updated : prev;
            });
        }
    }, [departments, loggedInUser?.department]);

    useEffect(() => {
        let subscriptions: Unsubscribe[] = [];
    
        const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
            // Clean up old subscriptions before setting up new ones
            subscriptions.forEach(sub => sub());
            subscriptions = [];
    
            if (user) {
                // Listen to global settings for ALL authenticated users
                const globalSettingsUnsub = onSnapshot(doc(db, 'global_settings', 'platform'), (doc) => {
                    if (doc.exists()) {
                        const data = doc.data() as PlatformSettings;
                        setPlatformSettings(data);
                        setFeaturePricesState(data.featurePrices || {});
                    }
                });
                subscriptions.push(globalSettingsUnsub);

                const userProfile = await fetchAndSetUser(user.uid);
    
                if (userProfile?.isSuperAdmin) {
                    // Super Admin specific listeners
                    const businessesUnsub = onSnapshot(collection(db, 'businesses'), (snapshot) => {
                        const businessesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Business));
                        setAllBusinesses(businessesData);
                    });
                    subscriptions.push(businessesUnsub);
    
                    const subRequestsUnsub = onSnapshot(query(collection(db, 'subscription_requests'), where('status', '==', 'Pending')), (snapshot) => {
                        const requestsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubscriptionRequest));
                        setSubscriptionRequests(requestsData);
                    });
                    subscriptions.push(subRequestsUnsub);
                    
                    // Super admin needs to see all users to link businesses to owners
                    const allUsersUnsub = onSnapshot(collection(db, 'users'), (snapshot) => {
                        const allUsersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
                        setUsersState(allUsersData);
                    });
                    subscriptions.push(allUsersUnsub);
    
                } else if (userProfile?.businessId) {
                    const { businessId } = userProfile;
    
                    const collections: { [key: string]: React.Dispatch<React.SetStateAction<any[]>> } = {
                        users: setUsersState,
                        departments: setDepartmentsState,
                        groups: setGroupsState,
                        products: setProductsState,
                        inventory: setInventoryState,
                        inventory_categories: setInventoryCategoriesState,
                        expense_categories: setExpenseCategoriesState,
                        requests: setRequestsState,
                        general_journal_ledger: setGeneralJournalLedgerEntriesState,
                        customers: setCustomersState,
                        suppliers: setSuppliersState,
                        job_orders: setJobOrdersState,
                        complaints: setComplaintsState,
                        reminders: setRemindersState,
                        tasks: setTasksState,
                        asset_reports: setAssetReportsState,
                        operations_account: setOperationsTransactionsState,
                        sales: setSalesState,
                        reservations: setReservationsState,
                        open_tickets: setOpenTicketsState,
                        voided_logs: setVoidedLogsState,
                        debts: setDebtsState,
                        pos_devices: setPosDevices,
                        printers: setPrintersState,
                        workshop_stages: setWorkshopStagesState,
                        taxes: setTaxesState,
                        payment_types: setPaymentTypesState,
                        shifts: setShiftsState,
                        access_codes: setAccessCodes,
                    };
    
                    Object.entries(collections).forEach(([name, setter]) => {
                        const q = query(collection(db, name), where("businessId", "==", businessId));
                        const unsubscribe = onSnapshot(q, (snapshot) => {
                            const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                            setter(data as any);
                        }, (error) => {
                            console.error('Error fetching ' + name + ':', error);
                        });
                        subscriptions.push(unsubscribe);
                    });
    
                    // Business profile
                    const businessDocRef = doc(db, 'businesses', businessId);
                    const businessUnsub = onSnapshot(businessDocRef, (docSnap) => {
                        if (docSnap.exists()) {
                            const data = docSnap.data() as Business;
                            setBusinessProfile({ ...data, id: docSnap.id });
                        }
                    });
                    subscriptions.push(businessUnsub);
    
                    // Settings
                    const settingsDocRef = doc(db, 'settings', businessId);
                    const settingsUnsub = onSnapshot(settingsDocRef, (doc) => {
                        if (doc.exists()) {
                            const settingsData = doc.data();
                            setFeatureSettingsState(settingsData.featureSettings || {});
                            setReceiptSettingsState(settingsData.receiptSettings || {});
                            setCurrencyState(settingsData.currency || 'NGN');
                            setExchangeRatesState(settingsData.exchangeRates || DEFAULT_EXCHANGE_RATES);
                            setWorkshopSettingsState(settingsData.workshopSettings || { pageTitle: 'WorkFlow' });
                            setFileManagerTabsState(settingsData.fileManagerTabs || []);
                        }
                    });
                    subscriptions.push(settingsUnsub);
                    
                    // Todos & Note (user-specific)
                    const noteQuery = query(collection(db, 'notes'), where("userId", "==", user.uid));
                    const noteUnsub = onSnapshot(noteQuery, (snapshot) => {
                        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Note));
                        data.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
                        setNotesState(data);
                    }, (error) => console.error("Error fetching notes:", error));
                    subscriptions.push(noteUnsub);
                }
            } else {
                setLoggedInUser(null);
                setLoadingUser(false);
                const allSetters = [
                    setPlatformSettings, setFeatureSettingsState, setFeaturePricesState, setBusinessProfile,
                    setAllBusinesses, setSubscriptionRequests, setPosDevices, setPrintersState, setWorkshopStagesState,
                    setReceiptSettingsState, setPaymentTypesState, setTaxesState, setUsersState, setDepartmentsState, setGroupsState,
                    setProductsState, setInventoryState, setInventoryCategoriesState, setExpenseCategoriesState, setRequestsState, setGeneralJournalLedgerEntriesState,
                    setCustomersState, setSuppliersState, setJobOrdersState, setComplaintsState, setRemindersState, setTasksState,
                    setNotesState, setAssetReportsState, setOperationsTransactionsState,
                    setSalesState, setReservationsState, setDebtsState, setVoidedLogsState, setOpenTicketsState,
                    setShiftsState, setAccessCodes, setFileManagerTabsState,
                ];
                allSetters.forEach(setter => (setter as any)([]));
                setPlatformSettings({}); setBusinessProfile(null);
            }
        });
    
        return () => {
            unsubscribeAuth();
            subscriptions.forEach(sub => sub());
        };
    }, [fetchAndSetUser]);
    

    const logout = async () => {
        if (loggedInUser && loggedInUser.businessId) {
            const batch = writeBatch(db);
            if (loggedInUser.temp_access_given) {
                batch.update(doc(db, 'users', loggedInUser.id), { temp_access_given: false });
            }
            await batch.commit();
        }

        await auth.signOut();
        setLoggedInUser(null);
        setSelectedBranch(null);
        setSelectedDevice(null);
        setOwnerSelectedBranch(null);
        window.localStorage.removeItem('selectedBranch');
        window.localStorage.removeItem('selectedDevice');
        window.localStorage.removeItem('ownerSelectedBranch');
        router.push('/sign-in');
    };

    const getPermissionsForDepartment = useCallback((departmentName: string) => {
        const departmentData = departments.find(d => d.name === departmentName);
        return departmentData?.permissions || [];
    }, [departments]);

    const setSettingsDoc = async (data: any) => {
        if (!loggedInUser?.businessId) return;
        const settingsDocRef = doc(db, 'settings', loggedInUser.businessId);
        try {
            await updateDoc(settingsDocRef, data);
        } catch {
            await setDoc(settingsDocRef, data, { merge: true });
        }
    };
    
    const createSetterWithDbSync = <T,>(
        state: T,
        setter: React.Dispatch<React.SetStateAction<T>>,
        dbField: string
    ) => {
        return (updatedValue: T | ((prev: T) => T)) => {
            setter((prevState) => {
                const finalValue = typeof updatedValue === 'function'
                    ? (updatedValue as (prevState: T) => T)(prevState)
                    : updatedValue;
                setSettingsDoc({ [dbField]: finalValue });
                return finalValue;
            });
        };
    };

    const updateBusinessProfile = async (data: Partial<Business>) => {
        if (!businessProfile?.id) return;
        const businessDocRef = doc(db, 'businesses', businessProfile.id);
        await updateDoc(businessDocRef, data);
    };

    const submitSubscriptionRequest = async (
        requestData: Omit<SubscriptionRequest, 'id' | 'businessName' | 'status' | 'date'>,
        proofOfPayment: File
    ) => {
        if (!loggedInUser?.businessId || !businessProfile?.name) {
            throw new Error("User or business not identified.");
        }

        const proofOfPaymentName = `${Date.now()}_${proofOfPayment.name}`;
        const proofOfPaymentPath = `subscription_proofs/${proofOfPaymentName}`;
        await uploadFile(loggedInUser.businessId, 'subscription_proofs', new File([proofOfPayment], proofOfPaymentName, { type: proofOfPayment.type }), () => {});
        const proofOfPaymentUrl = await getStoragePublicUrl(loggedInUser.businessId, `subscription_proofs/${proofOfPaymentName}`);

        const fullRequestData: Omit<SubscriptionRequest, 'id'> = {
            ...requestData,
            businessName: businessProfile.name,
            proofOfPaymentUrl,
            status: 'Pending',
            date: new Date().toISOString(),
        };
    
        await addDoc(collection(db, 'subscription_requests'), fullRequestData);
    };

    const setFeatureSettings = createSetterWithDbSync(featureSettings, setFeatureSettingsState, 'featureSettings');
    const setReceiptSettings = createSetterWithDbSync(receiptSettings, setReceiptSettingsState, 'receiptSettings');
    const setCurrency = createSetterWithDbSync(currency, setCurrencyState, 'currency');
    const setExchangeRates = createSetterWithDbSync(exchangeRates, setExchangeRatesState, 'exchangeRates');
    const setWorkshopSettings = createSetterWithDbSync(workshopSettings, setWorkshopSettingsState, 'workshopSettings');
    const setFileManagerTabs = createSetterWithDbSync(fileManagerTabs, setFileManagerTabsState, 'fileManagerTabs');
    
    const generateAccessCode = async (): Promise<AccessCode | null> => {
        if (!loggedInUser?.businessId) return null;
        const now = new Date();
        const expires = new Date(now.getTime() + 5 * 60 * 1000); // 5-minute validity

        const newCode: Omit<AccessCode, 'id'> = {
            code: Math.floor(1000 + Math.random() * 9000).toString(),
            status: 'valid',
            createdAt: now.toISOString(),
            expiresAt: expires.toISOString(),
            businessId: loggedInUser.businessId,
        };

        const docRef = await addDoc(collection(db, 'access_codes'), newCode);
        return { ...newCode, id: docRef.id };
    };

    const validateAndUseAccessCode = async (code: string): Promise<boolean> => {
        if (!loggedInUser?.businessId) return false;

        const now = new Date();
        const validCode = accessCodes.find(ac => 
            ac.code === code && 
            ac.status === 'valid' &&
            new Date(ac.expiresAt) > now
        );

        if (validCode && validCode.id) {
            await updateDoc(doc(db, 'access_codes', validCode.id), { status: 'used' });
            return true;
        }

        return false;
    };

    const updateUserTempAccess = async (userId: string, hasAccess: boolean) => {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, { temp_access_given: hasAccess });
    };

    const addDocFactory = (collectionName: string) => async (data: any): Promise<void> => { 
        if (!loggedInUser?.businessId) return;
        const rawData = { ...data, businessId: loggedInUser.businessId };
        const cleanedData: Record<string, any> = {};
        for (const [k, v] of Object.entries(rawData)) {
            if (v !== undefined) cleanedData[k] = v;
        }
        await addDoc(collection(db, collectionName), cleanedData); 
    };
    const updateDocFactory = (collectionName: string) => async (id: string, data: any) => { 
        const cleanedData: Record<string, any> = {};
        for (const [k, v] of Object.entries(data || {})) {
            if (v !== undefined) cleanedData[k] = v;
        }
        await setDoc(doc(db, collectionName, id), cleanedData, { merge: true }); 
    };
    const deleteDocFactory = (collectionName: string) => async (id: string, cachedData?: any) => { 
        await archiveAndSoftDelete({
            collectionName,
            id,
            docData: cachedData,
            user: loggedInUser,
            businessId: loggedInUser?.businessId
        });
    };

    const addPosDevice = async (device: Omit<PosDeviceType, 'id' | 'in_use_by_shift_id' | 'businessId'>) => {
      if (!loggedInUser?.businessId) return;
      await addDoc(collection(db, 'pos_devices'), { ...device, in_use_by_shift_id: null, businessId: loggedInUser.businessId });
    };
    const updatePosDevice = updateDocFactory('pos_devices');
    const deletePosDevice = deleteDocFactory('pos_devices');
    const addPrinter = addDocFactory('printers');
    const updatePrinter = updateDocFactory('printers');
    const deletePrinter = deleteDocFactory('printers');
    const addWorkshopStage = addDocFactory('workshop_stages');
    const updateWorkshopStage = updateDocFactory('workshop_stages');
    const deleteWorkshopStage = async (id: string): Promise<boolean> => {
        await archiveAndSoftDelete({
            collectionName: 'workshop_stages',
            id,
            user: loggedInUser,
            businessId: loggedInUser?.businessId
        });
        return true;
    };
    const addPaymentType = addDocFactory('payment_types');
    const updatePaymentType = updateDocFactory('payment_types');
    const deletePaymentType = deleteDocFactory('payment_types');
    const addTax = addDocFactory('taxes');
    const updateTax = updateDocFactory('taxes');
    const deleteTax = deleteDocFactory('taxes');
    const addCustomer = async (customer: Omit<Customer, 'id' | 'businessId' | 'created_at'>) => {
        if (!loggedInUser?.businessId) return;
        await addDoc(collection(db, 'customers'), { ...customer, businessId: loggedInUser.businessId, created_at: new Date().toISOString() });
    };
    const updateCustomer = updateDocFactory('customers');
    const deleteCustomer = deleteDocFactory('customers');
    const addSupplier = async (supplier: Omit<Supplier, 'id' | 'businessId' | 'created_at'>) => {
        if (!loggedInUser?.businessId) return;
        await addDoc(collection(db, 'suppliers'), { ...supplier, businessId: loggedInUser.businessId, created_at: new Date().toISOString() });
    };
    const updateSupplier = updateDocFactory('suppliers');
    const deleteSupplier = deleteDocFactory('suppliers');
    const addInventoryItem = async (item: Omit<InventoryItem, 'id' | 'businessId'>, id?: string) => {
        if (!loggedInUser?.businessId) return;
        const targetId = id || doc(collection(db, 'inventory')).id;
        await setDoc(doc(db, 'inventory', targetId), { ...item, businessId: loggedInUser.businessId });
    };
    const updateInventoryItem = updateDocFactory('inventory');
    const addInventoryCategory = addDocFactory('inventory_categories');
    const updateInventoryCategory = updateDocFactory('inventory_categories');
    const deleteInventoryCategory = async (id: string): Promise<boolean> => {
        if (inventory.some(item => item.inventoryCategoryId === id)) {
            return false;
        }
        const cat = inventoryCategories.find(c => c.id === id);
        await archiveAndSoftDelete({
            collectionName: 'inventory_categories',
            id,
            docData: cat,
            user: loggedInUser,
            businessId: loggedInUser?.businessId
        });
        return true;
    };
    const addExpenseCategory = addDocFactory('expense_categories');
    const updateExpenseCategory = updateDocFactory('expense_categories');
    const deleteExpenseCategory = async (id: string): Promise<boolean> => {
        if (requests.some(req => req.expenseCategoryId === id)) {
            return false;
        }
        const exp = expenseCategories.find(e => e.id === id);
        await archiveAndSoftDelete({
            collectionName: 'expense_categories',
            id,
            docData: exp,
            user: loggedInUser,
            businessId: loggedInUser?.businessId
        });
        return true;
    };
    const addRequest = addDocFactory('requests');
    const updateRequest = async (id: string, data: Partial<Request>) => {
        setRequestsState(prev => prev.map(r => (r.id === id || r.purchaseOrderNumber === id) ? { ...r, ...data } : r));
        await updateDocFactory('requests')(id, data);
    };
    const deleteRequest = async (idOrPo: string) => {
        let matchingReq = requests.find((r: Request) => r.id === idOrPo || r.purchaseOrderNumber === idOrPo);
        const targetId = matchingReq?.id || idOrPo;
        // Optimistically update local state immediately so UI refreshes without delay
        setRequestsState(prev => prev.filter((r: Request) => r.id !== targetId && r.purchaseOrderNumber !== idOrPo));

        if (isOnline) {
            try {
                // Fetch full data if matchingReq wasn't in memory
                if (!matchingReq) {
                    const snap = await getDoc(doc(db, 'requests', targetId));
                    if (snap.exists()) {
                        matchingReq = { id: snap.id, ...snap.data() } as Request;
                    } else {
                        const q1 = query(collection(db, 'requests'), where('purchaseOrderNumber', '==', idOrPo));
                        const snap1 = await getDocs(q1);
                        if (!snap1.empty) {
                            matchingReq = { id: snap1.docs[0].id, ...snap1.docs[0].data() } as Request;
                        }
                    }
                }

                // If this request moved inventory in or out, automatically reverse the impact!
                if (matchingReq) {
                    const reversal = await revertRequestInventoryImpact(matchingReq, 'DELETE', {
                        inventoryCatalog: inventory,
                        businessId: loggedInUser?.businessId || matchingReq.businessId
                    });
                    if (reversal.adjustments.length > 0) {
                        setInventoryState(prev => prev.map(inv => {
                            const adj = reversal.adjustments.find(a => a.inventoryId === inv.id || a.itemName.toLowerCase() === (inv.name || '').toLowerCase());
                            return adj ? { ...inv, quantity: adj.newQty } : inv;
                        }));
                    }
                }

                await archiveAndSoftDelete({
                    collectionName: 'requests',
                    id: targetId,
                    docData: matchingReq,
                    user: loggedInUser,
                    businessId: loggedInUser?.businessId || matchingReq?.businessId
                });
            } catch (error) {
                console.error("Error archiving and deleting request from Firestore by doc ID:", error);
            }
            // Fallback: delete any secondary requests that match either id or purchaseOrderNumber
            try {
                const q1 = query(collection(db, 'requests'), where('purchaseOrderNumber', '==', idOrPo));
                const snap1 = await getDocs(q1);
                snap1.forEach(async (d) => {
                    if (d.id !== targetId) {
                        const dData = d.data() as Request;
                        const rev = await revertRequestInventoryImpact(dData, 'DELETE', {
                            inventoryCatalog: inventory,
                            businessId: loggedInUser?.businessId || dData.businessId
                        });
                        if (rev.adjustments.length > 0) {
                            setInventoryState(prev => prev.map(inv => {
                                const adj = rev.adjustments.find(a => a.inventoryId === inv.id || a.itemName.toLowerCase() === (inv.name || '').toLowerCase());
                                return adj ? { ...inv, quantity: adj.newQty } : inv;
                            }));
                        }
                        await archiveAndSoftDelete({
                            collectionName: 'requests',
                            id: d.id,
                            docData: dData,
                            user: loggedInUser,
                            businessId: loggedInUser?.businessId || dData.businessId
                        });
                    }
                });
            } catch (e) {
                // Ignore query error if not indexed or offline
            }
        } else {
            const action: OfflineAction = {
                id: targetId,
                collection: 'requests',
                type: 'delete',
                timestamp: new Date().toISOString(),
            };
            setPendingActions(prev => [...prev, action]);
        }
    };
    const addJobOrder = addDocFactory('job_orders');
    const updateJobOrder = updateDocFactory('job_orders');
    const deleteJobOrder = deleteDocFactory('job_orders');
    
    const addGeneralJournalLedgerEntry = addDocFactory('general_journal_ledger');
    const updateGeneralJournalLedgerEntry = updateDocFactory('general_journal_ledger');
    const deleteGeneralJournalLedgerEntry = deleteDocFactory('general_journal_ledger');
    const addGroup = addDocFactory('groups');

    const addNote = async (noteData: Omit<Note, 'id' | 'businessId' | 'userId'>) => {
        if (!loggedInUser) return;
        await addDoc(collection(db, 'notes'), {
            ...noteData,
            userId: loggedInUser.id,
            businessId: loggedInUser.businessId,
        });
    };
    const deleteNote = deleteDocFactory('notes');
    
    const moveRequisitionToInventory = async (requisition: Request, movingItems: MovingItem[]) => {
        if (!loggedInUser?.businessId) return;
    
        const businessId = loggedInUser.businessId;
        const batch = writeBatch(db);
        let newInventoryCategories: InventoryCategory[] = [];
    
        for (const item of movingItems) {
            const quantityToAdd = item.quantity;
            if (quantityToAdd <= 0) continue;
            
            let finalInvoicePath: string | null = (item as any).invoicePath || null;
            let finalImageUrl: string | null = null;
            let finalWaybillPath: string | null = null;

            const cleanItemName = (item.name || "").trim().toLowerCase();
            const existingItem = inventory.find(
                (invItem) =>
                    (item.inventoryItemId && invItem.id === item.inventoryItemId) ||
                    (cleanItemName && (invItem.name || "").trim().toLowerCase() === cleanItemName)
            );
            const targetItemId = existingItem?.id || doc(collection(db, "inventory")).id;
            
            if (item.invoiceFile) {
                try {
                    const filePath = `inventory_invoices/${targetItemId}/${item.invoiceFile.name}`;
                    await uploadFile(businessId, `inventory_invoices/${targetItemId}`, item.invoiceFile, () => {});
                    finalInvoicePath = filePath;
                } catch(e) { console.error("Invoice upload failed:", e); }
            }
            
            if (item.waybillFile) {
                try {
                    const filePath = `incoming_waybills/${targetItemId}/${item.waybillFile.name}`;
                    await uploadFile(businessId, `incoming_waybills/${targetItemId}`, item.waybillFile, () => {});
                    finalWaybillPath = filePath;
                } catch(e) { console.error("Waybill upload failed:", e); throw new Error('Waybill upload failed for ' + item.name + '.'); }
            }
            
            if (item.imageFile) {
                 try {
                    const filePath = `inventory_images/${targetItemId}/${item.imageFile.name}`;
                    await uploadFile(businessId, `inventory_images/${targetItemId}`, item.imageFile, () => {});
                    finalImageUrl = await getStoragePublicUrl(businessId, filePath);
                } catch(e) { console.error("Image upload failed:", e); }
            }

            if (existingItem) {
                const newQuantity = (Number(existingItem.quantity) || 0) + Number(quantityToAdd);
                const updateData: Partial<InventoryItem> = { 
                    quantity: newQuantity,
                    price: Number(item.price) > 0 ? Number(item.price) : (Number(existingItem.price) || 0),
                    currency: requisition.currency || existingItem.currency || 'NGN',
                    exchangeRate: requisition.exchangeRate || existingItem.exchangeRate || 1,
                    invoicePath: finalInvoicePath || existingItem.invoicePath,
                    imageUrl: finalImageUrl || existingItem.imageUrl
                };
                if (item.inventoryCategoryId && item.inventoryCategoryId !== existingItem.inventoryCategoryId) {
                    updateData.inventoryCategoryId = item.inventoryCategoryId;
                }
                batch.update(doc(db, "inventory", existingItem.id), updateData);
            } else {
                let categoryId = item.inventoryCategoryId;
                if (!categoryId) {
                    let uncategorized = inventoryCategories.find(c => c.name === 'Uncategorized');
                    if (!uncategorized) {
                        const newCatRef = doc(collection(db, 'inventory_categories'));
                        uncategorized = { id: newCatRef.id, name: 'Uncategorized', businessId };
                        batch.set(newCatRef, { name: 'Uncategorized', businessId });
                        newInventoryCategories.push(uncategorized);
                    }
                    categoryId = uncategorized.id;
                }

                const newItemData: Omit<InventoryItem, 'id'> = {
                    name: item.name,
                    quantity: quantityToAdd,
                    price: item.price,
                    currency: requisition.currency || 'NGN',
                    exchangeRate: requisition.exchangeRate || 1,
                    inventoryCategoryId: categoryId,
                    businessId: businessId,
                    invoicePath: finalInvoicePath,
                    imageUrl: finalImageUrl
                };
                batch.set(doc(db, "inventory", targetItemId), newItemData);
            }
        }
        
        // Check for any items from requisition.items that were NOT included in movingItems (discrepancy: not received on ground)
        const movingItemIds = new Set(movingItems.map(m => m.id));
        const excludedItems = (requisition.items || []).filter(it => !movingItemIds.has(it.id));
        
        if (excludedItems.length > 0) {
            for (const exc of excludedItems) {
                const cleanExcName = (exc.name || "").trim().toLowerCase();
                const existingItem = inventory.find(
                    (invItem) =>
                        (exc.inventoryItemId && invItem.id === exc.inventoryItemId) ||
                        (cleanExcName && (invItem.name || "").trim().toLowerCase() === cleanExcName)
                );
                // If item has quantity <= 0 (placeholder waiting for intake), remove it so it vanishes from Out of Stock table!
                if (existingItem && Number(existingItem.quantity) <= 0) {
                    batch.delete(doc(db, "inventory", existingItem.id));
                }
            }

            const discrepancyNote = `\n[Stock In Discrepancy ${new Date().toLocaleDateString()}]: Excluded from inventory intake (not received on ground): ${excludedItems.map(e => `${e.name} (Qty: ${e.quantity})`).join(", ")}.`;
            const cleanMovingItems: RequestItem[] = movingItems.map(m => ({
                id: m.id,
                name: m.name,
                quantity: m.quantity,
                price: m.price,
                inventoryItemId: m.inventoryItemId,
            }));
            const updatedTotalCost = cleanMovingItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
            
            batch.update(doc(db, "requests", requisition.id), { 
                isMovedToInventory: true,
                items: cleanMovingItems,
                totalCost: updatedTotalCost,
                description: ((requisition.description || "") + discrepancyNote).trim()
            });
        } else {
            batch.update(doc(db, "requests", requisition.id), { isMovedToInventory: true });
        }
    
        try {
            await batch.commit();
            if (newInventoryCategories.length > 0) {
              setInventoryCategoriesState(prev => [...prev, ...newInventoryCategories]);
            }
        } catch (error) {
            console.error("Error moving requisition to inventory:", error);
            throw error;
        }
    };
    
    const addComplaint = addDocFactory('complaints');
    const updateComplaint = updateDocFactory('complaints');
    const deleteComplaint = deleteDocFactory('complaints');
    const addReminder = addDocFactory('reminders');
    const updateReminder = updateDocFactory('reminders');
    const deleteReminder = deleteDocFactory('reminders');
    const addTask = addDocFactory('tasks');
    const updateTask = updateDocFactory('tasks');
    const deleteTask = deleteDocFactory('tasks');
    const addAssetReport = addDocFactory('asset_reports');
    const updateAssetReport = updateDocFactory('asset_reports');
    const deleteAssetReport = deleteDocFactory('asset_reports');
    const addCertificateStatusOption = addDocFactory('certificate_status_options');
    const updateCertificateStatusOption = updateDocFactory('certificate_status_options');
    const deleteCertificateStatusOption = deleteDocFactory('certificate_status_options');
    const addOperationsTransaction = addDocFactory('operations_account');
    const deleteOperationsTransaction = deleteDocFactory('operations_account');
    
    const createSetter = <T extends {id?: string}>(collectionName: string, localSetter: React.Dispatch<React.SetStateAction<T[]>>) => 
        (value: React.SetStateAction<T[]>) => {
        localSetter(value);
    };

    const setProducts = createSetter('products', setProductsState);
    const setInventory = createSetter('inventory', setInventoryState);
    const setRequests = createSetter('requests', setRequestsState);
    const setGeneralJournalLedgerEntries = createSetter('general_journal_ledger', setGeneralJournalLedgerEntriesState);
    const setCustomers = createSetter('customers', setCustomersState);
    const setSales = createSetter('sales', setSalesState);
    const setReservations = createSetter('reservations', setReservationsState);
    const setDebts = createSetter('debts', setDebtsState);
    const setOpenTickets = createSetter('open_tickets', setOpenTicketsState);
    const setVoidedLogs = createSetter('voided_logs', setVoidedLogsState);
    const setDepartments = createSetter('departments', setDepartmentsState);


     const createOfflineDeleter = (collectionName: string, localSetter: React.Dispatch<React.SetStateAction<any[]>>) => 
        async (id: string) => {
        
        localSetter(prevState => prevState.filter(item => item.id !== id));
        
        if (isOnline) {
            await deleteDoc(doc(db, collectionName, id));
        } else {
            const action: OfflineAction = {
                id,
                collection: collectionName,
                type: 'delete',
                timestamp: new Date().toISOString(),
            };
            setPendingActions(prev => [...prev, action]);
        }
    };

    const deleteProduct = createOfflineDeleter('products', setProductsState);
    const deleteVoidedLog = createOfflineDeleter('voided_logs', setVoidedLogsState);

    const voidSale = async (saleId: string, voidedByEmployeeId: string) => {
        if (!loggedInUser?.businessId) return;
        const saleToVoid = sales.find(s => s.id === saleId);
        if (!saleToVoid) return;

        const reservationToVoid = reservations.find(r => r.sale_id === saleId);

        const batch = writeBatch(db);
        
        // 1. Create voided log
        const voidedLogRef = doc(collection(db, 'voided_logs'));
        const { customers, users, pos_devices, ...saleData } = saleToVoid;
        batch.set(voidedLogRef, {
            type: 'receipt',
            voided_by_employee_id: voidedByEmployeeId,
            created_at: new Date().toISOString(),
            data: saleData,
            businessId: loggedInUser.businessId,
        });
        
        // 2. Delete the original sale
        batch.delete(doc(db, 'sales', saleId));

        // 3. If there's a linked reservation, delete it
        if (reservationToVoid && reservationToVoid.id) {
            batch.delete(doc(db, 'reservations', reservationToVoid.id));
        }

        await batch.commit();
    };

    const restoreVoidedLog = async (logToRestore: VoidedLog) => {
        if (!logToRestore || logToRestore.type !== 'receipt') return;
        const saleToRestore = logToRestore.data as Sale;
    
        // 1. Optimistic UI update to prevent duplicates
        setSalesState(prev => [...prev.filter(s => s.id !== saleToRestore.id), saleToRestore]);
        setVoidedLogsState(prev => prev.filter(log => log.id !== logToRestore.id));
    
        if (isOnline) {
            // 2. If online, perform DB operations immediately
            const batch = writeBatch(db);
            batch.set(doc(db, 'sales', saleToRestore.id), saleToRestore);
            batch.delete(doc(db, 'voided_logs', logToRestore.id));
            await batch.commit();
        } else {
            // 3. If offline, queue the action for restore
            const action: OfflineAction = {
                id: logToRestore.id,
                collection: 'voided_logs',
                type: 'restore',
                timestamp: new Date().toISOString(),
                payload: saleToRestore,
            };
            setPendingActions(prev => [...prev, action]);
        }
    };
    
    const reactivateShift = async (shiftId: string, userId: string) => {
        if (!loggedInUser?.businessId) throw new Error("Not logged in or no business ID found.");

        const batch = writeBatch(db);
        
        // Reactivate the selected shift to 'temp-active'
        const shiftToReactivateRef = doc(db, 'shifts', shiftId);
        batch.update(shiftToReactivateRef, { status: 'temp-active', endTime: null });

        await batch.commit();
    };

    const closeShift = async (shiftId: string) => {
        const shiftToClose = shifts.find(s => s.id === shiftId);
        if (!shiftToClose) {
            console.error("Shift to close not found in local state.");
            return;
        }

        const batch = writeBatch(db);
        const shiftRef = doc(db, 'shifts', shiftId);

        // Update shift status
        batch.update(shiftRef, {
            status: 'closed',
            endTime: new Date().toISOString()
        });

        // Release the device if it's associated with this shift
        if (shiftToClose.posDeviceId) {
            const deviceRef = doc(db, 'pos_devices', shiftToClose.posDeviceId);
            batch.update(deviceRef, { in_use_by_shift_id: null });
        }

        await batch.commit();
    };
    
    const value: SettingsContextType = {
        zoomLevel, modalZoomLevel, zoomIn, zoomOut, resetZoom, modalZoomIn, modalZoomOut, resetModalZoom,
        platformSettings, setPlatformSettings,
        featureSettings, setFeatureSettings,
        featurePrices,
        businessProfile, updateBusinessProfile, submitSubscriptionRequest,
        allBusinesses, setAllBusinesses,
        subscriptionRequests, setSubscriptionRequests,
        posDevices, addPosDevice, updatePosDevice, deletePosDevice,
        printers, 
        workshopStages, addWorkshopStage, updateWorkshopStage, deleteWorkshopStage,
        receiptSettings, setReceiptSettings,
        paymentTypes, addPaymentType, updatePaymentType, deletePaymentType,
        taxes, addTax, updateTax, deleteTax,
        departments, setDepartments,
        users, setUsers: setUsersState,
        groups, addGroup,
        products, setProducts,
        inventory, setInventory,
        inventoryItems: inventory,
        inventoryCategories, addInventoryCategory, updateInventoryCategory, deleteInventoryCategory,
        rawMaterialCategories: inventoryCategories,
        expenseCategories, addExpenseCategory, updateExpenseCategory, deleteExpenseCategory,
        requests, setRequests,
        generalJournalLedgerEntries, setGeneralJournalLedgerEntries,
        addRequest,
        updateRequest,
        deleteRequest,
        addGeneralJournalLedgerEntry, updateGeneralJournalLedgerEntry, deleteGeneralJournalLedgerEntry,
        addJobOrder,
        updateJobOrder,
        deleteJobOrder,
        addOperationsTransaction,
        deleteOperationsTransaction,
        customers, setCustomers, addCustomer, updateCustomer, deleteCustomer,
        suppliers, addSupplier, updateSupplier, deleteSupplier,
        jobOrders, setJobOrders: setJobOrdersState,
        complaints, addComplaint, updateComplaint, deleteComplaint,
        reminders, addReminder, updateReminder, deleteReminder,
        tasks, addTask, updateTask, deleteTask,
        notes, setNotes: setNotesState, addNote, deleteNote,
        assetReports, addAssetReport, updateAssetReport, deleteAssetReport,
        operationsTransactions,
        sales, setSales,
        reservations, setReservations,
        debts, setDebts,
        voidedLogs, setVoidedLogs,
        openTickets, setOpenTickets,
        shifts,
        accessCodes,
        workshopSettings, setWorkshopSettings,
        fileManagerTabs, setFileManagerTabs,
        unreadChatCount,
        dashboardNotificationCount,
        workflowNotificationCount,
        complaintsNotificationCount,
        outOfStockCount,
        issuanceNotificationCount,
        fileManagerNotificationCount,
        operationsAccountNotificationCount,
        accountantWorkflowNotificationCount,
        jobOrdersNotificationCount,
        tasksNotificationCount,
        requestsNotificationCount,
        requisitionsNotificationCount,
        assetInspectionNotificationCount,
        dailyLogsNotificationCount,
        addCertificateStatusOption, updateCertificateStatusOption, deleteCertificateStatusOption,
        moveRequisitionToInventory,
        addInventoryItem, updateInventoryItem,
        generateAccessCode,
        validateAndUseAccessCode,
        updateUserTempAccess,
        getPublicUrl: getStoragePublicUrl,
        loggedInUser,
        loadingUser,
        logout,
        selectedBranch, setSelectedBranch,
        selectedDevice, setSelectedDevice,
        ownerSelectedBranch, setOwnerSelectedBranch,
        currency, setCurrency,
        exchangeRates, setExchangeRates,
        getPermissionsForDepartment,
        debtToSettle, setDebtToSettle,
        printableData, setPrintableData,
        isPrintModalOpen, setIsPrintModalOpen,
        voidSale,
        reactivateShift,
        closeShift,
        deleteProduct,
        deleteVoidedLog,
        restoreVoidedLog,
    };

    return createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings() {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
}
