
"use client";

import { createContext, useContext, useState, ReactNode, createElement, useEffect, useCallback, useRef } from 'react';
import { collection, onSnapshot, doc, getDoc, writeBatch, where, query, getDocs, addDoc, updateDoc, deleteDoc, setDoc, limit, orderBy } from "firebase/firestore";
import type { AnyPermission } from '@/lib/permissions';
import type { User, BranchType, PosDeviceType, Department as Role, PrinterType, ReceiptSettings, Tax, Sale, Debt, Reservation, Category, Product, OpenTicket, VoidedLog, UserDepartment, SaleItem, Shift, AccessCode, OfflineAction, JobOrder, Customer, InventoryItem, Request, InventoryCategory, WorkshopStage, BusinessSettings, Business, Complaint, Reminder, Supplier, PaymentType, RequestItem, SubscriptionRequest, CertificateStatusOption, Task, Todo, Note, GeneralJournalEntry, ExpenseCategory, GeneralLedgerEntry } from '@/lib/types';
import { teamManagementPermissions, pageAccessPermissions, fileManagementPermissions, settingsPermissions } from "./permissions";
import { seedDatabaseWithMockData } from "@/lib/mock-data";
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, Unsubscribe } from "firebase/auth";
import { useOnlineStatus } from './use-online-status';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { useToast } from './use-toast';

export type { FeatureSettings, BranchType, PosDeviceType, PrinterType, ReceiptSettings, PaymentType, Tax, Role as Department, UserDepartment, CertificateStatusOption } from '@/lib/types';

export type FeatureSettings = Record<string, boolean>;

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
    products: Product[];
    inventory: InventoryItem[];
    inventoryCategories: InventoryCategory[];
    expenseCategories: ExpenseCategory[];
    requests: Request[];
    customers: Customer[];
    suppliers: Supplier[];
    jobOrders: JobOrder[];
    complaints: Complaint[];
    reminders: Reminder[];
    tasks: Task[];
    todos: Todo[];
    note: Note | null;
    journalEntries: GeneralJournalEntry[];
    generalLedgerEntries: GeneralLedgerEntry[];
    sales: Sale[];
    reservations: Reservation[];
    debts: Debt[];
    voidedLogs: VoidedLog[];
    openTickets: OpenTicket[];
    shifts: Shift[];
    accessCodes: AccessCode[];
    workshopSettings: BusinessSettings['workshopSettings'];
    
    // Data setters (now write to DB)
    setPlatformSettings: React.Dispatch<React.SetStateAction<PlatformSettings>>;
    setNote: React.Dispatch<React.SetStateAction<Note | null>>;
    setFeatureSettings: (value: React.SetStateAction<FeatureSettings>) => void;
    updateBusinessProfile: (data: Partial<Business>) => Promise<void>;
    submitSubscriptionRequest: (requestData: Omit<SubscriptionRequest, 'id' | 'businessName' | 'status' | 'date'>, proofOfPayment: File) => Promise<void>;
    setWorkshopSettings: (value: React.SetStateAction<BusinessSettings['workshopSettings']>) => void;
    addPosDevice: (device: Omit<PosDeviceType, 'id' | 'in_use_by_shift_id' | 'businessId'>) => Promise<void>;
    updatePosDevice: (id: string, device: Partial<PosDeviceType>) => Promise<void>;
    deletePosDevice: (id: string) => Promise<void>;
    addWorkshopStage: (stage: Omit<WorkshopStage, 'id' | 'businessId'>) => Promise<void>;
    updateWorkshopStage: (id: string, stage: Partial<WorkshopStage>) => Promise<void>;
    deleteWorkshopStage: (id: string) => Promise<boolean>;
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
    addInventoryCategory: (category: Omit<InventoryCategory, 'id' | 'businessId'>) => Promise<void>;
    updateInventoryCategory: (id: string, category: Partial<InventoryCategory>) => Promise<void>;
    deleteInventoryCategory: (id: string) => Promise<boolean>;
    addExpenseCategory: (category: Omit<ExpenseCategory, 'id' | 'businessId'>) => Promise<void>;
    updateExpenseCategory: (id: string, category: Partial<ExpenseCategory>) => Promise<void>;
    deleteExpenseCategory: (id: string) => Promise<boolean>;
    addRequest: (request: Omit<Request, 'id' | 'businessId'>) => Promise<void>;
    deleteRequest: (requestId: string) => Promise<void>;
    moveRequisitionToInventory: (requisition: Request, items: MovingItem[]) => Promise<void>;
    addComplaint: (complaint: Omit<Complaint, 'id' | 'businessId'>) => Promise<void>;
    updateComplaint: (id: string, complaint: Partial<Complaint>) => Promise<void>;
    deleteComplaint: (id: string) => Promise<void>;
    addReminder: (reminder: Omit<Reminder, 'id' | 'businessId'>) => Promise<void>;
    updateReminder: (id: string, reminder: Partial<Reminder>) => Promise<void>;
    deleteReminder: (id: string) => Promise<void>;
    addTask: (task: Omit<Task, 'id' | 'businessId'>) => Promise<void>;
    updateTask: (id: string, task: Partial<Task>) => Promise<void>;
    addJournalEntry: (entry: Omit<GeneralJournalEntry, 'id' | 'businessId'>) => Promise<void>;
    updateJournalEntry: (id: string, entry: Partial<GeneralJournalEntry>) => Promise<void>;
    deleteJournalEntry: (id: string) => Promise<void>;
    addGeneralLedgerEntry: (entry: Omit<GeneralLedgerEntry, 'id' | 'businessId'>) => Promise<void>;
    updateGeneralLedgerEntry: (id: string, entry: Partial<GeneralLedgerEntry>) => Promise<void>;
    deleteGeneralLedgerEntry: (id: string) => Promise<void>;
    generateAccessCode: () => Promise<AccessCode | null>;
    validateAndUseAccessCode: (code: string) => Promise<boolean>;
    updateUserTempAccess: (userId: string, hasAccess: boolean) => Promise<void>;
    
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
    const [products, setProductsState] = useState<Product[]>([]);
    const [inventory, setInventoryState] = useState<InventoryItem[]>([]);
    const [inventoryCategories, setInventoryCategoriesState] = useState<InventoryCategory[]>([]);
    const [expenseCategories, setExpenseCategoriesState] = useState<ExpenseCategory[]>([]);
    const [requests, setRequestsState] = useState<Request[]>([]);
    const [customers, setCustomersState] = useState<Customer[]>([]);
    const [suppliers, setSuppliersState] = useState<Supplier[]>([]);
    const [jobOrders, setJobOrdersState] = useState<JobOrder[]>([]);
    const [complaints, setComplaintsState] = useState<Complaint[]>([]);
    const [reminders, setRemindersState] = useState<Reminder[]>([]);
    const [tasks, setTasksState] = useState<Task[]>([]);
    const [todos, setTodosState] = useState<Todo[]>([]);
    const [note, setNote] = useState<Note | null>(null);
    const [journalEntries, setJournalEntriesState] = useState<GeneralJournalEntry[]>([]);
    const [generalLedgerEntries, setGeneralLedgerEntriesState] = useState<GeneralLedgerEntry[]>([]);
    const [sales, setSalesState] = useState<Sale[]>([]);
    const [reservations, setReservationsState] = useState<Reservation[]>([]);
    const [debts, setDebtsState] = useState<Debt[]>([]);
    const [voidedLogs, setVoidedLogsState] = useState<VoidedLog[]>([]);
    const [openTickets, setOpenTicketsState] = useState<OpenTicket[]>([]);
    const [shifts, setShiftsState] = useState<Shift[]>([]);
    const [currency, setCurrencyState] = useState<string>('$');
    const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
    const [workshopSettings, setWorkshopSettingsState] = useState<BusinessSettings['workshopSettings']>({ pageTitle: 'WorkFlow' });
    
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
                console.log("Processing " + pendingActions.length + " pending offline actions...");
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
    
                } else if (userProfile?.businessId) {
                    const { businessId } = userProfile;
    
                    const collections = {
                        users: setUsersState,
                        departments: setDepartmentsState,
                        products: setProductsState,
                        inventory: setInventoryState,
                        inventory_categories: setInventoryCategoriesState,
                        expense_categories: setExpenseCategoriesState,
                        requests: setRequestsState,
                        customers: setCustomersState,
                        suppliers: setSuppliersState,
                        job_orders: setJobOrdersState,
                        complaints: setComplaintsState,
                        reminders: setRemindersState,
                        tasks: setTasksState,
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
                        manual_entries: setJournalEntriesState,
                        general_ledger_entries: setGeneralLedgerEntriesState,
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
                    const businessUnsub = onSnapshot(businessDocRef, (doc) => {
                        if (doc.exists()) setBusinessProfile({ id: doc.id, ...doc.data() } as Business);
                    });
                    subscriptions.push(businessUnsub);
    
                    // Settings
                    const settingsDocRef = doc(db, 'settings', businessId);
                    const settingsUnsub = onSnapshot(settingsDocRef, (doc) => {
                        if (doc.exists()) {
                            const settingsData = doc.data();
                            setFeatureSettingsState(settingsData.featureSettings || {});
                            setReceiptSettingsState(settingsData.receiptSettings || {});
                            setCurrencyState(settingsData.currency || '$');
                            setWorkshopSettingsState(settingsData.workshopSettings || { pageTitle: 'WorkFlow' });
                        }
                    });
                    subscriptions.push(settingsUnsub);
                    
                    // Todos & Note (user-specific)
                    const todosQuery = query(collection(db, 'todos'), where("userId", "==", user.uid));
                    const todosUnsub = onSnapshot(todosQuery, (snapshot) => {
                        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Todo));
                        data.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
                        setTodosState(data);
                    }, (error) => console.error("Error fetching todos:", error));
                    subscriptions.push(todosUnsub);

                    const noteQuery = query(collection(db, 'notes'), where("userId", "==", user.uid), limit(1));
                    const noteUnsub = onSnapshot(noteQuery, (snapshot) => {
                        if (!snapshot.empty) {
                            const doc = snapshot.docs[0];
                            setNote({ id: doc.id, ...doc.data() } as Note);
                        } else {
                            setNote(null);
                        }
                    }, (error) => console.error("Error fetching note:", error));
                    subscriptions.push(noteUnsub);
                }
            } else {
                setLoggedInUser(null);
                setLoadingUser(false);
                const allSetters = [
                    setPlatformSettings, setFeatureSettingsState, setFeaturePricesState, setBusinessProfile,
                    setAllBusinesses, setSubscriptionRequests, setPosDevices, setPrintersState, setWorkshopStagesState,
                    setReceiptSettingsState, setPaymentTypesState, setTaxesState, setUsersState, setDepartmentsState,
                    setProductsState, setInventoryState, setInventoryCategoriesState, setExpenseCategoriesState, setRequestsState,
                    setCustomersState, setSuppliersState, setJobOrdersState, setComplaintsState, setRemindersState, setTasksState,
                    setTodosState, setNote, setJournalEntriesState, setGeneralLedgerEntriesState,
                    setSalesState, setReservationsState, setDebtsState, setVoidedLogsState, setOpenTicketsState,
                    setShiftsState, setAccessCodes, 
                ];
                allSetters.forEach(setter => (setter as any)([]));
                setPlatformSettings({}); setBusinessProfile(null); setNote(null);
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
        await setDoc(settingsDocRef, data, { merge: true });
    };
    
    const createSetterWithDbSync = <T,>(
        state: T,
        setter: React.Dispatch<React.SetStateAction<T>>,
        dbField: string
    ) => {
        return (newValue: React.SetStateAction<T>) => {
            const updatedValue = typeof newValue === 'function'
                ? (newValue as (prevState: T) => T)(state)
                : newValue;
            setter(updatedValue);
            setSettingsDoc({ [dbField]: updatedValue });
        };
    };

    const updateBusinessProfile = async (data: Partial<Business>) => {
        if (!businessProfile?.id) return;
        const businessDocRef = doc(db, 'businesses', businessProfile.id);
        await updateDoc(businessDocRef, data);
    };

    const submitSubscriptionRequest = async (
        requestData: Omit<SubscriptionRequest, 'id' | 'businessName' | 'status' | 'date' | 'proofOfPaymentUrl'>,
        proofOfPayment: File
    ) => {
        if (!loggedInUser?.businessId || !businessProfile?.name) {
            throw new Error("User or business not identified.");
        }

        const proofOfPaymentName = Date.now() + '_' + proofOfPayment.name;
        const proofOfPaymentPath = "subscription_proofs/" + proofOfPaymentName;
        await uploadFile(loggedInUser.businessId, 'subscription_proofs', new File([proofOfPayment], proofOfPaymentName, { type: proofOfPayment.type }), () => {});
        const proofOfPaymentUrl = await getPublicUrl(loggedInUser.businessId, "subscription_proofs/" + proofOfPaymentName);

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
    const setWorkshopSettings = createSetterWithDbSync(workshopSettings, setWorkshopSettingsState, 'workshopSettings');
    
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

    const addDocFactory = (collectionName: string) => async (data: any) => { 
        if (!loggedInUser?.businessId) return;
        const docRef = await addDoc(collection(db, collectionName), { ...data, businessId: loggedInUser.businessId }); 
        const docData = { ...data, id: docRef.id, businessId: loggedInUser.businessId };
        
        // This is a simplified way to update local state. It assumes the setter can take a function.
        const stateUpdater = `set${collectionName.charAt(0).toUpperCase() + collectionName.slice(1)}State` as keyof typeof collectionsMap;
        const collectionsMap: any = {
            'pos_devices': setPosDevices,
            'printers': setPrintersState,
            'workshop_stages': setWorkshopStagesState,
            'payment_types': setPaymentTypesState,
            'taxes': setTaxesState,
            'customers': setCustomersState,
            'suppliers': setSuppliersState,
            'inventory_categories': setInventoryCategoriesState,
            'expense_categories': setExpenseCategoriesState,
            'requests': setRequestsState,
            'complaints': setComplaintsState,
            'reminders': setRemindersState,
            'tasks': setTasksState,
        };
        if (collectionsMap[collectionName]) {
            collectionsMap[collectionName]((prev: any[]) => [...prev, docData]);
        }
    };
    const updateDocFactory = (collectionName: string) => async (id: string, data: any) => { 
        await updateDoc(doc(db, collectionName, id), data); 
        const stateUpdater = `set${collectionName.charAt(0).toUpperCase() + collectionName.slice(1)}State` as keyof typeof collectionsMap;
        const collectionsMap: any = {
            'pos_devices': setPosDevices,
            'printers': setPrintersState,
            'workshop_stages': setWorkshopStagesState,
            'payment_types': setPaymentTypesState,
            'taxes': setTaxesState,
            'customers': setCustomersState,
            'suppliers': setSuppliersState,
            'inventory_categories': setInventoryCategoriesState,
            'expense_categories': setExpenseCategoriesState,
            'requests': setRequestsState,
            'complaints': setComplaintsState,
            'reminders': setRemindersState,
            'tasks': setTasksState,
        };
        if (collectionsMap[collectionName]) {
            collectionsMap[collectionName]((prev: any[]) => prev.map(item => item.id === id ? {...item, ...data} : item));
        }
    };
    const deleteDocFactory = (collectionName: string) => async (id: string) => { 
        await deleteDoc(doc(db, collectionName, id)); 
        const stateUpdater = `set${collectionName.charAt(0).toUpperCase() + collectionName.slice(1)}State` as keyof typeof collectionsMap;
        const collectionsMap: any = {
            'pos_devices': setPosDevices,
            'printers': setPrintersState,
            'workshop_stages': setWorkshopStagesState,
            'payment_types': setPaymentTypesState,
            'taxes': setTaxesState,
            'customers': setCustomersState,
            'suppliers': setSuppliersState,
            'inventory_categories': setInventoryCategoriesState,
            'expense_categories': setExpenseCategoriesState,
            'requests': setRequestsState,
            'complaints': setComplaintsState,
            'reminders': setRemindersState,
            'tasks': setTasksState,
        };
        if (collectionsMap[collectionName]) {
            collectionsMap[collectionName]((prev: any[]) => prev.filter(item => item.id !== id));
        }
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
        // In a real app, you might check if the stage is in use.
        await deleteDoc(doc(db, 'workshop_stages', id));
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
    const addInventoryCategory = addDocFactory('inventory_categories');
    const updateInventoryCategory = updateDocFactory('inventory_categories');
    const deleteInventoryCategory = async (id: string): Promise<boolean> => {
        // Check if any inventory items are using this category
        if (inventory.some(item => item.inventoryCategoryId === id)) {
            return false;
        }
        await deleteDoc(doc(db, 'inventory_categories', id));
        return true;
    };
    const addExpenseCategory = addDocFactory('expense_categories');
    const updateExpenseCategory = updateDocFactory('expense_categories');
    const deleteExpenseCategory = async (id: string): Promise<boolean> => {
        if (requests.some(req => req.expenseCategoryId === id)) {
            return false;
        }
        await deleteDoc(doc(db, 'expense_categories', id));
        return true;
    };
    const addRequest = addDocFactory('requests');
    const deleteRequest = deleteDocFactory('requests');
    
    const moveRequisitionToInventory = async (requisition: Request, movingItems: MovingItem[]) => {
        if (!loggedInUser?.businessId) return;
    
        const businessId = loggedInUser.businessId;
        const batch = writeBatch(db);
        let newInventoryCategories: InventoryCategory[] = [];
    
        for (const item of movingItems) {
            const quantityToAdd = item.quantity;
            if (quantityToAdd <= 0) continue;
            
            let finalInvoicePath: string | null = null;
            let finalImageUrl: string | null = null;
            let finalWaybillPath: string | null = null;

            const existingItem = inventory.find(invItem => invItem.name === item.name && invItem.price === item.price);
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
                    finalImageUrl = await getPublicUrl(businessId, filePath);
                } catch(e) { console.error("Image upload failed:", e); }
            }

            if (existingItem) {
                const newQuantity = (existingItem.quantity || 0) + quantityToAdd;
                const updateData: Partial<InventoryItem> = { 
                    quantity: newQuantity,
                    price: item.price,
                    invoicePath: finalInvoicePath || existingItem.invoicePath,
                    imageUrl: finalImageUrl || existingItem.imageUrl
                };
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
                    inventoryCategoryId: categoryId,
                    businessId: businessId,
                    invoicePath: finalInvoicePath,
                    imageUrl: finalImageUrl
                };
                batch.set(doc(db, "inventory", targetItemId), newItemData);
            }
        }
        
        batch.update(doc(db, "requests", requisition.id), { isMovedToInventory: true });
    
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

    const addJournalEntry = async (data: Omit<GeneralJournalEntry, 'id' | 'businessId'>) => {
        if (!loggedInUser?.businessId) return;
        const docRef = await addDoc(collection(db, 'manual_entries'), { ...data, businessId: loggedInUser.businessId });
        setJournalEntriesState(prev => [{...data, id: docRef.id, businessId: loggedInUser!.businessId }, ...prev]);
    };
    const updateJournalEntry = async (id: string, data: Partial<GeneralJournalEntry>) => {
        await updateDoc(doc(db, 'manual_entries', id), data);
        setJournalEntriesState(prev => prev.map(e => e.id === id ? {...e, ...data} : e));
    };
    const deleteJournalEntry = async (id: string) => {
        await deleteDoc(doc(db, 'manual_entries', id));
        setJournalEntriesState(prev => prev.filter(e => e.id !== id));
    };

    const addGeneralLedgerEntry = async (data: Omit<GeneralLedgerEntry, 'id' | 'businessId'>) => {
        if (!loggedInUser?.businessId) return;
        const docRef = await addDoc(collection(db, 'general_ledger_entries'), { ...data, businessId: loggedInUser.businessId });
        setGeneralLedgerEntriesState(prev => [{ ...data, id: docRef.id, businessId: loggedInUser!.businessId }, ...prev]);
    };
    const updateGeneralLedgerEntry = async (id: string, data: Partial<GeneralLedgerEntry>) => {
        await updateDoc(doc(db, 'general_ledger_entries', id), data);
        setGeneralLedgerEntriesState(prev => prev.map(e => e.id === id ? { ...e, ...data } : e));
    };
    const deleteGeneralLedgerEntry = async (id: string) => {
        await deleteDoc(doc(db, 'general_ledger_entries', id));
        setGeneralLedgerEntriesState(prev => prev.filter(e => e.id !== id));
    };


    const createSetter = <T extends {id?: string}>(collectionName: string, localSetter: React.Dispatch<React.SetStateAction<T[]>>) => 
        (value: React.SetStateAction<T[]>) => {
        localSetter(value);
    };

    const setProducts = createSetter('products', setProductsState);
    const setInventory = createSetter('inventory', setInventoryState);
    const setRequests = createSetter('requests', setRequestsState);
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
    
    const addCertificateStatusOption = addDocFactory('certificate_status_options');
    const updateCertificateStatusOption = updateDocFactory('certificate_status_options');
    const deleteCertificateStatusOption = deleteDocFactory('certificate_status_options');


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
        products, setProducts,
        inventory, setInventory,
        inventoryCategories, addInventoryCategory, updateInventoryCategory, deleteInventoryCategory,
        expenseCategories, addExpenseCategory, updateExpenseCategory, deleteExpenseCategory,
        requests, setRequests,
        addRequest,
        deleteRequest,
        customers, setCustomers, addCustomer, updateCustomer, deleteCustomer,
        suppliers, addSupplier, updateSupplier, deleteSupplier,
        jobOrders, setJobOrders: setJobOrdersState,
        complaints, addComplaint, updateComplaint, deleteComplaint,
        reminders, addReminder, updateReminder, deleteReminder,
        tasks, addTask, updateTask,
        todos,
        note, setNote,
        journalEntries,
        addJournalEntry,
        updateJournalEntry,
        deleteJournalEntry,
        generalLedgerEntries,
        addGeneralLedgerEntry,
        updateGeneralLedgerEntry,
        deleteGeneralLedgerEntry,
        sales, setSales,
        reservations, setReservations,
        debts, setDebts,
        voidedLogs, setVoidedLogs,
        openTickets, setOpenTickets,
        shifts,
        accessCodes,
        workshopSettings, setWorkshopSettings,
        moveRequisitionToInventory,
        generateAccessCode,
        validateAndUseAccessCode,
        updateUserTempAccess,
        addCertificateStatusOption,
        updateCertificateStatusOption,
        deleteCertificateStatusOption,
        loggedInUser,
        loadingUser,
        logout,
        selectedBranch, setSelectedBranch,
        selectedDevice, setSelectedDevice,
        ownerSelectedBranch, setOwnerSelectedBranch,
        currency, setCurrency,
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
