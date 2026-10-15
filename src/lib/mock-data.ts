

import { WriteBatch, doc, collection } from "firebase/firestore";
import { db } from "./firebase";
import type { JobOrder, JobOrderItem, Customer, Role, AnyPermission } from "./types";
import { 
  ALL_ACTION_PERMISSIONS, 
  APP_PAGE_DEFINITIONS, 
  DEFAULT_ROLE_PAGES, 
  DEFAULT_ROLE_PERMISSIONS 
} from "./permissions";

// --- MOCK DATA GENERATION ---

export const MOCK_INITIAL_DEPARTMENTS: Omit<Role, 'businessId' | 'id'>[] = [
    { 
      name: "Owner", 
      permissions: ALL_ACTION_PERMISSIONS.map(p => p.id) as AnyPermission[], 
      allowedPages: APP_PAGE_DEFINITIONS.map(p => p.href),
      canViewAmounts: true 
    },
    { 
      name: "Administrator", 
      permissions: ALL_ACTION_PERMISSIONS.map(p => p.id) as AnyPermission[], 
      allowedPages: APP_PAGE_DEFINITIONS.map(p => p.href),
      canViewAmounts: true 
    },
    { 
      name: "Manager", 
      permissions: (DEFAULT_ROLE_PERMISSIONS["Manager"] || []) as AnyPermission[], 
      allowedPages: DEFAULT_ROLE_PAGES["Manager"] || [],
      canViewAmounts: true 
    },
    {
      name: "Storekeeper",
      permissions: (DEFAULT_ROLE_PERMISSIONS["Storekeeper"] || []) as AnyPermission[],
      allowedPages: DEFAULT_ROLE_PAGES["Storekeeper"] || [],
      canViewAmounts: false,
    },
    { 
      name: "Staff", 
      permissions: (DEFAULT_ROLE_PERMISSIONS["Staff"] || []) as AnyPermission[], 
      allowedPages: DEFAULT_ROLE_PAGES["Staff"] || [],
      canViewAmounts: false 
    },
    { 
      name: 'Cashier', 
      permissions: (DEFAULT_ROLE_PERMISSIONS["Cashier"] || ["CAN_VIEW_AMOUNTS"]) as AnyPermission[], 
      allowedPages: DEFAULT_ROLE_PAGES["Cashier"] || [],
      canViewAmounts: true 
    },
    { 
      name: 'Waitress', 
      permissions: (DEFAULT_ROLE_PERMISSIONS["Waitress"] || []) as AnyPermission[], 
      allowedPages: DEFAULT_ROLE_PAGES["Waitress"] || [],
      canViewAmounts: false 
    },
    { 
      name: 'Bar Man', 
      permissions: (DEFAULT_ROLE_PERMISSIONS["Bar Man"] || ["VIEW_FILES"]) as AnyPermission[], 
      allowedPages: DEFAULT_ROLE_PAGES["Bar Man"] || [],
      canViewAmounts: false 
    },
];

// Helper to generate unique IDs
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).substr(2, 9)}`;

const MOCK_CUSTOMERS: Omit<Customer, 'id'|'businessId'|'created_at'>[] = [
    { name: 'Ciscon', email: 'contact@ciscon.com', phone: '123-456-7890' },
    { name: 'DrillTech', email: 'info@drilltech.com', phone: '987-654-3210' },
];

const MOCK_TAXES = [
    { name: "Sales Tax", rate: 0.0, type: "Added", is_default: true },
];

const MOCK_PAYMENT_TYPES = [
    { name: 'Cash', type: 'Cash' },
    { name: 'Card', type: 'Card' },
    { name: 'Bank Transfer', type: 'Other' },
];

const MOCK_WORKSHOP_STAGES = [
    { name: "Machining", order: 1 },
    { name: "Finishing", order: 2 },
    { name: "Inspection", order: 3 },
];

const MOCK_JOB_ORDER_ITEMS: Omit<JobOrderItem, 'id'>[] = [
    { serialNumber: "1", description: 'CROSSOVER: 3-1/2" 9.2# V.TOP PIN x 2-7/8" 6.5# L80 HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "2", description: 'CROSSOVER: 2-7/8" 6.5# HCS BOX X 3-1/2" 9.3# CSH PIN', quantity: 1, remark: 'Pending' },
];

const generateInitialBusinessData = (ownerId: string, businessName: string) => {
  const settings = {
    receiptSettings: {},
    currency: "USD",
    workshopSettings: {
        pageTitle: "WorkFlow"
    }
  };

  return {
    settings,
  };
};

export const seedDatabaseWithMockData = (batch: WriteBatch, businessId: string, ownerId: string) => {
  const addWithBusinessId = (collectionName: string, data: any, idField?: string) => {
    const docRef = idField ? doc(db, collectionName, idField) : doc(collection(db, collectionName));
    const item = { ...data, businessId, created_at: new Date().toISOString() };
    batch.set(docRef, item);
    return { ...item, id: docRef.id };
  };
    
  MOCK_INITIAL_DEPARTMENTS.forEach(item => {
    addWithBusinessId("departments", item);
  });
  
  MOCK_TAXES.forEach(item => addWithBusinessId("taxes", item));
  MOCK_PAYMENT_TYPES.forEach(item => addWithBusinessId("payment_types", item));
  MOCK_WORKSHOP_STAGES.forEach(item => addWithBusinessId("workshop_stages", item));

  const cisconCustomer = addWithBusinessId("customers", MOCK_CUSTOMERS[0]);
  MOCK_CUSTOMERS.slice(1).forEach(item => addWithBusinessId("customers", item));

  const jobOrderItems = MOCK_JOB_ORDER_ITEMS.map(item => ({ ...item, id: uid('joi'), isCompleted: false }));
  const jobOrder: Omit<JobOrder, 'id' | 'businessId'> = {
      jobOrderNumber: "2024-001",
      customerId: cisconCustomer.id,
      customerName: cisconCustomer.name,
      date: new Date().toISOString(),
      type: 'Order',
      status: "Not Started",
      paymentStatus: 'Unpaid',
      payments: [],
      items: jobOrderItems,
      requestDocuments: [],
      finalCost: 0,
  };
  addWithBusinessId("job_orders", jobOrder);

  const { settings } = generateInitialBusinessData(ownerId, "Your Business");

  batch.set(doc(db, "settings", businessId), settings);
};
