

import { WriteBatch, doc, collection } from "firebase/firestore";
import { db } from "./firebase";
import type { JobOrder, JobOrderItem, Customer, Role, AnyPermission } from "./types";
import { teamManagementPermissions, pageAccessPermissions, fileManagementPermissions, settingsPermissions } from "./permissions";

// --- MOCK DATA GENERATION ---

export const MOCK_INITIAL_DEPARTMENTS: Omit<Role, 'businessId' | 'id'>[] = [
    { name: "Owner", permissions: [...Object.keys(fileManagementPermissions), ...Object.keys(teamManagementPermissions), ...Object.keys(settingsPermissions)] as AnyPermission[] },
    { name: "Administrator", permissions: [...Object.keys(fileManagementPermissions), ...Object.keys(teamManagementPermissions), ...Object.keys(settingsPermissions)] as AnyPermission[] },
    { name: "Manager", permissions: ["VIEW_FILES", "UPLOAD_FILES", "DOWNLOAD_FILES", "APPROVE_DOCUMENTS", "VIEW_USERS", "MANAGE_USERS"] },
    { name: "Staff", permissions: ["VIEW_FILES", "UPLOAD_FILES", "DOWNLOAD_FILES"] },
    { name: 'Cashier', permissions: [] },
    { name: 'Waitress', permissions: [] },
    { name: 'Bar Man', permissions: [] },
];

// Helper to generate unique IDs
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).substr(2, 9)}`;

// 1. Define static base data for a fresh setup
const MOCK_CATEGORIES = [
  // User can create their own categories
];

const MOCK_PRODUCTS: any[] = [
  // User will add their own products
];

const MOCK_CUSTOMERS: Omit<Customer, 'id'|'businessId'|'created_at'>[] = [
    { name: 'Ciscon', email: 'contact@ciscon.com', phone: '123-456-7890' },
    { name: 'DrillTech', email: 'info@drilltech.com', phone: '987-654-3210' },
];

const MOCK_POS_DEVICES: any[] = [
    // No default POS devices
];

const MOCK_PRINTERS: any[] = [
    // User can configure printers as needed
];

const MOCK_TAXES = [
    { name: "Sales Tax", rate: 0.0, type: "Added", is_default: true },
];

const MOCK_PAYMENT_TYPES = [
    { name: 'Cash', type: 'Cash' },
    { name: 'Others', type: 'Other' },
];

const MOCK_WORKSHOP_STAGES = [
    { name: "Machining", order: 1 },
    { name: "Finishing", order: 2 },
    { name: "Inspection", order: 3 },
];

const MOCK_JOB_ORDER_ITEMS: Omit<JobOrderItem, 'id'>[] = [
    { serialNumber: "1", description: 'CROSSOVER: 3-1/2" 9.2# V.TOP PIN x 2-7/8" 6.5# L80 HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "2", description: 'CROSSOVER: 2-7/8" 6.5# HCS BOX X 3-1/2" 9.3# CSH PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "3", description: 'CROSSOVER: 3-1/2" 9.3# CSH BOX X 2-7/8" 6.5# HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "4", description: '2-7/8" WEG 2/2-7/8" 6.5# HCS Box X HALF MULE SHOE', quantity: 1, remark: 'Pending' },
    { serialNumber: "5", description: 'CROSSOVER: 3-1/2" 9.2# V.TOP PIN x 2-7/8" 6.5# L80 HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "6", description: 'CROSSOVER: 2-7/8" 6.5# HCS BOX X 3-1/2" 9.3# CSH PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "7", description: 'CROSSOVER: 3-1/2" 9.3# CSH BOX X 2-7/8" 6.5# HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "8", description: '4.00 X 3.01, NO GO LOCATOR, 41XX (80), WITH 2-7/8" HCS BOX x 3.625-8 STUB ACME PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "9", description: 'CROSSOVER: 3.625-8 STUB ACME BOX X 2-7/8" HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "10", description: 'CROSSOVER: 2-7/8" HCS BOX X 3.625-8 STUB ACME PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "11", description: 'CROSSOVER: 7-5/8" BTC BOX X 6-5/8" 24# BTC PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "12", description: 'CROSSOVER: 6-5/8" 24# BTC BOX X 5-1/2" 17# BTC PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "13", description: '6.000 X 4.765, NO GO LOCATOR, 41XX (80), NITRILE BONDED, 5-1/2(17) BTC BOX X 5.459-8 STUB ACME PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "14", description: 'CROSSOVER: 7-5/8" BTC BOX X 6-5/8" 24# BTC PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "15", description: 'CROSSOVER: 6-5/8" 24# BTC BOX X 5-1/2" 17# BTC PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "16", description: '6.000 X 4.765, NO GO LOCATOR, 41XX (80), NITRILE BONDED, 5-1/2(17) BTC BOX X 5.459-8 STUB ACME PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "17", description: 'CROSSOVER: 7-5/8" BTC BOX X 2-7/8" 6.5# HCS PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "18", description: 'CROSSOVER: 2-7/8" 6.5# HCS PIN X 5-1/2(17) BTC BOX', quantity: 1, remark: 'Pending' },
    { serialNumber: "19", description: '6.000 X 4.765, NO GO LOCATOR, 41XX (80), NITRILE BONDED, 5-1/2(17) BTC BOX X 5.459-8 STUB ACME PIN', quantity: 1, remark: 'Pending' },
    { serialNumber: "20", description: 'CROSSOVER: 5.459-8 STUB ACME BOX x 2-7/8" HCS PIN', quantity: 1, remark: 'Pending' },
];


// 2. This function now generates an empty state, not mock data
const generateInitialBusinessData = (ownerId: string, businessName: string) => {
  const settings = {
    receiptSettings: {},
    currency: "$",
  };

  return {
    settings,
  };
};

// 3. The main seeding function
export const seedDatabaseWithMockData = (batch: WriteBatch, businessId: string, ownerId: string) => {
  const addWithBusinessId = (collectionName: string, data: any, idField?: string) => {
    const docRef = idField ? doc(db, collectionName, idField) : doc(collection(db, collectionName));
    const item = { ...data, id: docRef.id, businessId, created_at: new Date().toISOString() };
    batch.set(docRef, item);
    return item; // Return the full item with its new ID
  };
    
  // --- Add essential configuration data to batch ---
  MOCK_INITIAL_DEPARTMENTS.forEach(item => {
    const permissions = [...item.permissions];
    if (item.name === 'Owner' || item.name === 'Administrator') {
      permissions.push('BULK_DELETE_RECORDS');
      permissions.push('VIEW_FINANCIALS');
      permissions.push('VIEW_OPERATIONS_TRACKER');
      permissions.push('VIEW_CLIENT_BASE');
    }
    addWithBusinessId("departments", { name: item.name, permissions: permissions });
  });
  
  MOCK_TAXES.forEach(item => addWithBusinessId("taxes", item));
  MOCK_PAYMENT_TYPES.forEach(item => addWithBusinessId("payment_types", item));
  MOCK_WORKSHOP_STAGES.forEach(item => addWithBusinessId("workshop_stages", item));


  // --- Add initial customers ---
  const cisconCustomer = addWithBusinessId("customers", MOCK_CUSTOMERS[0]);
  MOCK_CUSTOMERS.slice(1).forEach(item => addWithBusinessId("customers", item));

  // --- Add initial job order for Ciscon ---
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

  // --- Add settings document ---
  const { settings } = generateInitialBusinessData(ownerId, "Your Business");

  batch.set(doc(db, "settings", businessId), settings);
};
