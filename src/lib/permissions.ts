import { 
    Briefcase, 
    MessageSquareWarning, 
    FileText, 
    ShoppingCart, 
    DollarSign, 
    TrendingUp, 
    Warehouse, 
    Camera, 
    Folder, 
    Contact, 
    Users, 
    Settings, 
    Wrench, 
    MessageSquare, 
    HandHelping, 
    ClipboardList, 
    LayoutDashboard, 
    BarChart, 
    FileSignature, 
    Building2, 
    ClipboardCheck, 
    ArrowLeftRight, 
    Workflow, 
    BookUser, 
    Banknote, 
    Upload, 
    Download, 
    Trash2, 
    Edit, 
    Share2, 
    CheckCircle2, 
    UserPlus, 
    Shield, 
    ShieldCheck, 
    AlertTriangle, 
    Building, 
    CreditCard, 
    Lock, 
    ReceiptText, 
    type LucideIcon 
} from 'lucide-react';
import type { User, Department } from './types';

export interface ActionPermissionDef {
    id: string;
    label: string;
    description: string;
    icon: LucideIcon;
    category: "Financial & Commercial" | "Inventory & Warehouse" | "Job Orders & Workshop" | "File Management" | "Team & Access" | "Settings & Security";
    tag: string;
    themeColor: "emerald" | "amber" | "blue" | "sky" | "purple" | "slate";
    activeBadgeText?: string;
    inactiveBadgeText?: string;
    isValuationToggle?: boolean;
}

export const FINANCIAL_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "CAN_VIEW_AMOUNTS",
        label: "View Amounts & Financial Values (Prices, Rates, Totals, Costs)",
        description: "View pricing, item valuations, daily rental rates, financial totals, and costs across WorkFlow, Job Orders, Requests, and Requisitions (Staff restriction when OFF).",
        icon: DollarSign,
        category: "Financial & Commercial",
        tag: "Commercial Valuation",
        themeColor: "emerald",
        activeBadgeText: "Amounts Visible",
        inactiveBadgeText: "Restricted (Hidden)",
        isValuationToggle: true,
    },
    {
        id: "VIEW_FINANCIALS",
        label: "Access Financial Statements & Accounts",
        description: "View profit & loss statements, income and expenditure accounts, and general ledger reports.",
        icon: Banknote,
        category: "Financial & Commercial",
        tag: "Financial Statements",
        themeColor: "emerald",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Restricted",
    },
    {
        id: "VIEW_OPERATIONS_TRACKER",
        label: "Access Operations Tracker",
        description: "Track accounts receivable (unpaid jobs) and accounts payable (unpaid operational expenses).",
        icon: TrendingUp,
        category: "Financial & Commercial",
        tag: "Receivables & Payables",
        themeColor: "emerald",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Restricted",
    },
    {
        id: "APPROVE_REQUISITIONS",
        label: "Approve Purchase Orders & Requisitions",
        description: "Review and grant financial approval on purchase requisitions, PO creation, and disbursements.",
        icon: ShoppingCart,
        category: "Financial & Commercial",
        tag: "Requisitions / PO",
        themeColor: "emerald",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Restricted",
    },
];

export const INVENTORY_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "MANAGE_INVENTORY",
        label: "Manage Stock Inventory Catalog",
        description: "Create, edit, adjust stock quantities, update unit costs, and categorize inventory stock items.",
        icon: Warehouse,
        category: "Inventory & Warehouse",
        tag: "Stock Catalog",
        themeColor: "amber",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "PROCESS_STOCK_MOVEMENT",
        label: "Process Stock In & Stock Out",
        description: "Receive supplier restocking intake and execute store issuance to staff or job orders.",
        icon: ArrowLeftRight,
        category: "Inventory & Warehouse",
        tag: "Stock Movement",
        themeColor: "amber",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_STOCK_REQUESTS",
        label: "Manage Stock Requisitions & Requests",
        description: "Review, approve, and fulfill material requests (From Stock and For Stock) submitted by teams.",
        icon: FileText,
        category: "Inventory & Warehouse",
        tag: "Stock Requests",
        themeColor: "amber",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "PERFORM_USAGE_INSPECTION",
        label: "Perform Material Usage Inspections",
        description: "Conduct physical on-site inspections verifying actual material usage against job orders.",
        icon: ClipboardCheck,
        category: "Inventory & Warehouse",
        tag: "Usage Audit",
        themeColor: "amber",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "USE_QUICK_INVENTORY",
        label: "Quick Barcode & Camera Stock Intake",
        description: "Use mobile camera scanner and rapid barcode capture to quickly intake stock into the warehouse.",
        icon: Camera,
        category: "Inventory & Warehouse",
        tag: "Rapid Intake",
        themeColor: "amber",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
];

export const WORKSHOP_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "MANAGE_JOB_ORDERS",
        label: "Create & Manage Job Orders",
        description: "Create, edit, and update customer repair and rental job orders, client terms, and order schedules.",
        icon: Briefcase,
        category: "Job Orders & Workshop",
        tag: "Job Orders",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "ADVANCE_WORKSHOP_STAGES",
        label: "Advance WorkFlow Production Stages",
        description: "Move jobs through production/repair stages (Diagnostics, Work in Progress, Testing, Completion).",
        icon: Wrench,
        category: "Job Orders & Workshop",
        tag: "WorkFlow Stages",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_TASKS",
        label: "Manage Operational Tasks",
        description: "Create, assign, update priority, and complete operational tasks across job orders.",
        icon: ClipboardList,
        category: "Job Orders & Workshop",
        tag: "Tasks",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "ISSUE_CERTIFICATES",
        label: "Issue Handover & Completion Certificates",
        description: "Generate, authorize, and issue job completion, testing, and delivery certificates to clients.",
        icon: FileSignature,
        category: "Job Orders & Workshop",
        tag: "Certificates",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_COMPLAINTS",
        label: "Manage Customer Complaints",
        description: "Log, investigate, track resolution status, and resolve customer complaints and service tickets.",
        icon: MessageSquareWarning,
        category: "Job Orders & Workshop",
        tag: "Service & Support",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "INSPECT_ASSETS",
        label: "Conduct Asset Condition Inspections",
        description: "Perform routine condition assessments, maintenance logs, and verification checks on company assets.",
        icon: Building2,
        category: "Job Orders & Workshop",
        tag: "Asset Care",
        themeColor: "blue",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
];

export const FILE_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "VIEW_FILES",
        label: "View Files & Cloud Folders",
        description: "Browse and open documents, job attachments, and shared media across cloud storage.",
        icon: Folder,
        category: "File Management",
        tag: "Cloud Files",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "UPLOAD_FILES",
        label: "Upload Files & Attachments",
        description: "Upload new documents, receipts, job photos, inspection pictures, and invoices.",
        icon: Upload,
        category: "File Management",
        tag: "Uploads",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "DOWNLOAD_FILES",
        label: "Download & Export Files",
        description: "Download and export stored files, certificates, reports, and job documents to local devices.",
        icon: Download,
        category: "File Management",
        tag: "Downloads",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "DELETE_FILES",
        label: "Delete Files & Folders",
        description: "Permanently delete documents and remove folder structures from cloud storage.",
        icon: Trash2,
        category: "File Management",
        tag: "File Clean-up",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "RENAME_FILES",
        label: "Rename Files & Folders",
        description: "Rename existing documents, attachments, and folder names in the file manager.",
        icon: Edit,
        category: "File Management",
        tag: "File Edit",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MOVE_FILES",
        label: "Move & Organize Files",
        description: "Relocate documents between different project folders and departmental directories.",
        icon: ArrowLeftRight,
        category: "File Management",
        tag: "File Structure",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "SHARE_FILES",
        label: "Share Files with External Clients",
        description: "Generate secure external viewing links and client document download packages.",
        icon: Share2,
        category: "File Management",
        tag: "Client Sharing",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "APPROVE_DOCUMENTS",
        label: "Approve Workflow Documents",
        description: "Sign off and approve pending compliance documents in multi-step review workflows.",
        icon: CheckCircle2,
        category: "File Management",
        tag: "Doc Approval",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_WORKFLOWS",
        label: "Configure Document Workflows",
        description: "Create and manage document approval stages, routing rules, and verification chains.",
        icon: Workflow,
        category: "File Management",
        tag: "Doc Governance",
        themeColor: "sky",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
];

export const TEAM_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "VIEW_USERS",
        label: "View Team Directory & Profiles",
        description: "View all team members, contact information, job titles, and assigned departments.",
        icon: Users,
        category: "Team & Access",
        tag: "Team Directory",
        themeColor: "purple",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_USERS",
        label: "Manage Team Members",
        description: "Create new user accounts, update staff details, assign roles, and reset credentials.",
        icon: UserPlus,
        category: "Team & Access",
        tag: "User Admin",
        themeColor: "purple",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "VIEW_DEPARTMENTS",
        label: "View Roles & Permission Details",
        description: "Inspect defined company roles, permission allocations, and access privileges.",
        icon: Shield,
        category: "Team & Access",
        tag: "Role Inspection",
        themeColor: "purple",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_DEPARTMENTS",
        label: "Configure Roles & Permissions",
        description: "Create, edit, and configure custom roles, specialized page access, and action permissions.",
        icon: ShieldCheck,
        category: "Team & Access",
        tag: "Role Governance",
        themeColor: "purple",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "BULK_DELETE_RECORDS",
        label: "Bulk Delete Database Records",
        description: "High-privilege permission to permanently bulk delete data records across tables.",
        icon: AlertTriangle,
        category: "Team & Access",
        tag: "Danger Zone",
        themeColor: "purple",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
];

export const SETTINGS_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    {
        id: "MANAGE_BRANCHES",
        label: "Manage Company Branches",
        description: "Add and configure company branches, workshop facilities, and operating locations.",
        icon: Building,
        category: "Settings & Security",
        tag: "Branches",
        themeColor: "slate",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_BILLING",
        label: "Manage Billing & Subscription Plan",
        description: "View subscription status, manage billing cycles, upgrade tier, and download receipts.",
        icon: CreditCard,
        category: "Settings & Security",
        tag: "Billing",
        themeColor: "slate",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
    {
        id: "MANAGE_SECURITY",
        label: "Manage Security & Access Codes",
        description: "Configure system security policies, session timeouts, and master verification access codes.",
        icon: Lock,
        category: "Settings & Security",
        tag: "Security",
        themeColor: "slate",
        activeBadgeText: "Allowed",
        inactiveBadgeText: "Blocked",
    },
];

export const ALL_ACTION_PERMISSIONS: ActionPermissionDef[] = [
    ...FINANCIAL_ACTION_PERMISSIONS,
    ...INVENTORY_ACTION_PERMISSIONS,
    ...WORKSHOP_ACTION_PERMISSIONS,
    ...FILE_ACTION_PERMISSIONS,
    ...TEAM_ACTION_PERMISSIONS,
    ...SETTINGS_ACTION_PERMISSIONS,
];

export interface ActionPermissionCategory {
    id: string;
    title: string;
    description: string;
    icon: LucideIcon;
    themeColor: "emerald" | "amber" | "blue" | "sky" | "purple" | "slate";
    permissions: ActionPermissionDef[];
}

export const ACTION_PERMISSION_CATEGORIES: ActionPermissionCategory[] = [
    {
        id: "section-financial",
        title: "Financial & Commercial Privileges",
        description: "Pricing visibility, commercial valuations, financial ledgers, and PO approvals.",
        icon: DollarSign,
        themeColor: "emerald",
        permissions: FINANCIAL_ACTION_PERMISSIONS,
    },
    {
        id: "section-inventory",
        title: "Inventory & Warehouse Operations",
        description: "Stock cataloging, material intake/issuance, requests, and usage auditing.",
        icon: Warehouse,
        themeColor: "amber",
        permissions: INVENTORY_ACTION_PERMISSIONS,
    },
    {
        id: "section-workshop",
        title: "Job Orders & Workshop Operations",
        description: "Job order creation, production workflow advancement, certificates, and complaints.",
        icon: Wrench,
        themeColor: "blue",
        permissions: WORKSHOP_ACTION_PERMISSIONS,
    },
    {
        id: "section-files",
        title: "File Management",
        description: "Cloud storage, uploads, folder governance, client sharing, and approval flows.",
        icon: Folder,
        themeColor: "sky",
        permissions: FILE_ACTION_PERMISSIONS,
    },
    {
        id: "section-team",
        title: "Team & Access Administration",
        description: "User profiles, role configurations, access policies, and master deletion privileges.",
        icon: Users,
        themeColor: "purple",
        permissions: TEAM_ACTION_PERMISSIONS,
    },
    {
        id: "section-settings",
        title: "System Settings & Security",
        description: "Company branch management, billing subscriptions, and security credentials.",
        icon: Settings,
        themeColor: "slate",
        permissions: SETTINGS_ACTION_PERMISSIONS,
    },
];

// Backward-compatible exports for existing consumers
export const fileManagementPermissions: Record<string, { label: string }> = Object.fromEntries(
    FILE_ACTION_PERMISSIONS.map(p => [p.id, { label: p.label }])
);

export const teamManagementPermissions: Record<string, { label: string }> = Object.fromEntries(
    TEAM_ACTION_PERMISSIONS.map(p => [p.id, { label: p.label }])
);

export const settingsPermissions: Record<string, { label: string }> = Object.fromEntries(
    SETTINGS_ACTION_PERMISSIONS.map(p => [p.id, { label: p.label }])
);

export const inventoryPermissions: Record<string, { label: string }> = Object.fromEntries(
    INVENTORY_ACTION_PERMISSIONS.map(p => [p.id, { label: p.label }])
);

export const pageAccessPermissions: Record<string, { label: string }> = {
    VIEW_FINANCIALS: { label: "View Financials page" },
    VIEW_OPERATIONS_TRACKER: { label: "View Operations Tracker page" },
    VIEW_CLIENT_BASE: { label: "View Client Base page" },
    PERFORM_USAGE_INSPECTION: { label: "Perform Usage Inspection" },
    CAN_VIEW_AMOUNTS: { label: "View Amounts & Financial Values (Prices, Rates, Totals, Costs)" },
};

export type FileManagementPermission = string;
export type TeamManagementPermission = string;
export type SettingsPermission = string;
export type PageAccessPermission = string;
export type InventoryPermission = string;

export type AnyPermission = string;

export interface AppPageDef {
    href: string;
    label: string;
    category: "Core" | "Operations" | "Inventory & Stock" | "Financials & Accounting" | "Management & Tools";
    description: string;
    icon: LucideIcon;
    featureFlag?: string;
    permission?: AnyPermission;
}

export const APP_PAGE_DEFINITIONS: AppPageDef[] = [
    // Core
    { href: "/dashboard", label: "Dashboard", category: "Core", description: "Overview of business operations", icon: LayoutDashboard, featureFlag: 'dashboard' },
    { href: "/chat", label: "Chat", category: "Core", description: "Real-time team communication", icon: MessageSquare, featureFlag: 'chat' },

    // Operations
    { href: "/job-orders", label: "Job Orders", category: "Operations", description: "Customer repair and rental job orders", icon: Briefcase, featureFlag: 'job-orders' },
    { href: "/workshop", label: "WorkFlow", category: "Operations", description: "Production / repair workflow stages", icon: Wrench, featureFlag: 'workshop' },
    { href: "/tasks", label: "Tasks", category: "Operations", description: "Job and internal team tasks", icon: ClipboardList, featureFlag: 'tasks' },
    { href: "/work-performance", label: "Work Performance", category: "Operations", description: "Employee work output and activity", icon: BarChart, featureFlag: 'work-performance' },
    { href: "/certificate", label: "Certificate", category: "Operations", description: "Work completion and delivery certificates", icon: FileSignature, featureFlag: 'certificate' },
    { href: "/complaints", label: "Complaints", category: "Operations", description: "Log and resolve customer complaints", icon: MessageSquareWarning, featureFlag: 'complaints' },
    { href: "/asset-inspection", label: "Asset Inspection", category: "Operations", description: "Company asset condition and inspection", icon: Building2, featureFlag: 'financials' },
    { href: "/usage-inspection", label: "Usage Inspection", category: "Operations", description: "Verify material usage on jobs", icon: ClipboardCheck, featureFlag: 'usage-inspection', permission: "PERFORM_USAGE_INSPECTION" },

    // Inventory & Stock
    { href: "/stockmovement", label: "Stock In & Out", category: "Inventory & Stock", description: "Warehouse restocking intake and store issuance", icon: ArrowLeftRight, featureFlag: 'issuance', permission: "PROCESS_STOCK_MOVEMENT" },
    { href: "/requests", label: "Requests", category: "Inventory & Stock", description: "Requisitions from stock and for stock", icon: FileText, featureFlag: 'requests' },
    { href: "/inventory", label: "Inventory", category: "Inventory & Stock", description: "Full inventory stock management", icon: Warehouse, featureFlag: 'inventory', permission: "MANAGE_INVENTORY" },
    { href: "/quick-inventory", label: "Daily Logs", category: "Inventory & Stock", description: "Log workshop waybills, deliveries, material intake, and daily records", icon: FileText, featureFlag: 'quick-inventory' },

    // Financials & Accounting
    { href: "/requisitions", label: "Requisitions/PO", category: "Financials & Accounting", description: "Purchase requisitions and purchase orders", icon: ShoppingCart, featureFlag: 'requisitions' },
    { href: "/accountant-workflow-desk", label: "Accountant Desk", category: "Financials & Accounting", description: "Expense verification and accounting approvals", icon: Workflow },
    { href: "/general-journal-ledger", label: "General Journal Ledger", category: "Financials & Accounting", description: "General journal and ledger entries", icon: BookUser, featureFlag: 'requisitions' },
    { href: "/financials", label: "Financials", category: "Financials & Accounting", description: "Income, expenditures and financial statements", icon: DollarSign, featureFlag: 'financials', permission: "VIEW_FINANCIALS" },
    { href: "/accounting", label: "Accounting", category: "Financials & Accounting", description: "Accounting records and ledger statements", icon: Banknote, featureFlag: 'financials', permission: "VIEW_FINANCIALS" },
    { href: "/operations-account", label: "Operations Account", category: "Financials & Accounting", description: "Operations banking and transaction tracking", icon: Banknote, featureFlag: 'financials', permission: "VIEW_FINANCIALS" },
    { href: "/operations-tracker", label: "Operations Tracker", category: "Financials & Accounting", description: "Track paid/unpaid jobs and operational expenses", icon: TrendingUp, featureFlag: 'operations-tracker', permission: "VIEW_OPERATIONS_TRACKER" },

    // Management & Tools
    { href: "/file-manager", label: "File Manager", category: "Management & Tools", description: "Cloud business documents and reports", icon: Folder, featureFlag: 'file-manager' },
    { href: "/client-base", label: "Client Base", category: "Management & Tools", description: "Customer and supplier directory", icon: Contact, featureFlag: 'client-base', permission: "VIEW_CLIENT_BASE" },
    { href: "/team", label: "Team Management", category: "Management & Tools", description: "Manage users, roles and access control", icon: Users, featureFlag: 'team', permission: "MANAGE_USERS" },
];

export interface DefaultRoleConfig {
    name: string;
    description: string;
    canViewAmounts: boolean;
    allowedPages: string[];
    permissions: string[];
}

export const DEFAULT_BUSINESS_ROLES: DefaultRoleConfig[] = [
    {
        name: "Owner",
        description: "Business Owner with unrestricted master access across all financial, operational, workshop, inventory, and system administrative functions.",
        canViewAmounts: true,
        allowedPages: APP_PAGE_DEFINITIONS.map(p => p.href),
        permissions: ALL_ACTION_PERMISSIONS.map(p => p.id),
    },
    {
        name: "Administrator",
        description: "System & Operations Administrator managing team members, roles, workflows, and all operational modules with full access.",
        canViewAmounts: true,
        allowedPages: APP_PAGE_DEFINITIONS.map(p => p.href),
        permissions: ALL_ACTION_PERMISSIONS.map(p => p.id),
    },
    {
        name: "Accountant",
        description: "Financial Director & Executive Accountant reporting directly to the Owner, with full administrative and financial authority across all company operations.",
        canViewAmounts: true,
        allowedPages: APP_PAGE_DEFINITIONS.map(p => p.href),
        permissions: ALL_ACTION_PERMISSIONS.map(p => p.id),
    },
    {
        name: "Storekeeper",
        description: "Warehouse & Stock Controller managing physical inventory catalog, stock-in/out, material requests, and usage inspections. Financial amounts and commercial pricing are restricted.",
        canViewAmounts: false,
        allowedPages: [
            "/dashboard",
            "/chat",
            "/stockmovement",
            "/requests",
            "/inventory",
            "/quick-inventory",
            "/usage-inspection",
            "/tasks",
            "/file-manager",
        ],
        permissions: [
            "MANAGE_INVENTORY",
            "PROCESS_STOCK_MOVEMENT",
            "MANAGE_STOCK_REQUESTS",
            "PERFORM_USAGE_INSPECTION",
            "USE_QUICK_INVENTORY",
            "MANAGE_TASKS",
            "VIEW_FILES",
            "UPLOAD_FILES",
            "DOWNLOAD_FILES",
            "VIEW_USERS",
        ],
    },
    {
        name: "Workshop Manager",
        description: "Workshop Supervisor leading job orders, production stages, completion certificates, customer complaints, quality testing, and technician tasks. Financial values are restricted by default.",
        canViewAmounts: false,
        allowedPages: [
            "/dashboard",
            "/chat",
            "/job-orders",
            "/workshop",
            "/tasks",
            "/work-performance",
            "/certificate",
            "/complaints",
            "/asset-inspection",
            "/usage-inspection",
            "/requests",
            "/quick-inventory",
            "/client-base",
            "/file-manager",
        ],
        permissions: [
            "MANAGE_JOB_ORDERS",
            "ADVANCE_WORKSHOP_STAGES",
            "MANAGE_TASKS",
            "ISSUE_CERTIFICATES",
            "MANAGE_COMPLAINTS",
            "INSPECT_ASSETS",
            "PERFORM_USAGE_INSPECTION",
            "VIEW_FILES",
            "UPLOAD_FILES",
            "DOWNLOAD_FILES",
            "SHARE_FILES",
            "VIEW_USERS",
        ],
    },
    {
        name: "Staff",
        description: "Frontline Workshop Technician executing assigned tasks, reporting stage progress, and requesting parts. Commercial amounts and administration tools are restricted.",
        canViewAmounts: false,
        allowedPages: [
            "/dashboard",
            "/chat",
            "/workshop",
            "/tasks",
            "/requests",
            "/complaints",
            "/quick-inventory",
        ],
        permissions: [
            "ADVANCE_WORKSHOP_STAGES",
            "MANAGE_TASKS",
            "VIEW_FILES",
            "UPLOAD_FILES",
        ],
    },
];

export const DEFAULT_ROLE_PAGES: Record<string, string[]> = {
    Owner: APP_PAGE_DEFINITIONS.map(p => p.href),
    Administrator: APP_PAGE_DEFINITIONS.map(p => p.href),
    Accountant: APP_PAGE_DEFINITIONS.map(p => p.href),
    Storekeeper: [
        "/dashboard",
        "/chat",
        "/stockmovement",
        "/requests",
        "/inventory",
        "/quick-inventory",
        "/usage-inspection",
        "/tasks",
        "/file-manager",
    ],
    "Workshop Manager": [
        "/dashboard",
        "/chat",
        "/job-orders",
        "/workshop",
        "/tasks",
        "/work-performance",
        "/certificate",
        "/complaints",
        "/asset-inspection",
        "/usage-inspection",
        "/requests",
        "/quick-inventory",
        "/client-base",
        "/file-manager",
    ],
    Staff: [
        "/dashboard",
        "/chat",
        "/workshop",
        "/tasks",
        "/requests",
        "/complaints",
        "/quick-inventory",
    ],
    // Backward compatibility aliases
    Manager: [
        "/dashboard",
        "/chat",
        "/job-orders",
        "/workshop",
        "/tasks",
        "/work-performance",
        "/certificate",
        "/complaints",
        "/asset-inspection",
        "/usage-inspection",
        "/requests",
        "/quick-inventory",
        "/client-base",
        "/file-manager",
    ],
    Cashier: [
        "/dashboard",
        "/chat",
        "/requests",
    ],
    Waitress: [
        "/dashboard",
        "/chat",
    ],
    "Bar Man": [
        "/dashboard",
        "/chat",
        "/requests",
    ],
};

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
    Owner: ALL_ACTION_PERMISSIONS.map(p => p.id),
    Administrator: ALL_ACTION_PERMISSIONS.map(p => p.id),
    Accountant: ALL_ACTION_PERMISSIONS.map(p => p.id),
    Storekeeper: [
        "MANAGE_INVENTORY",
        "PROCESS_STOCK_MOVEMENT",
        "MANAGE_STOCK_REQUESTS",
        "PERFORM_USAGE_INSPECTION",
        "USE_QUICK_INVENTORY",
        "MANAGE_TASKS",
        "VIEW_FILES",
        "UPLOAD_FILES",
        "DOWNLOAD_FILES",
        "VIEW_USERS",
    ],
    "Workshop Manager": [
        "MANAGE_JOB_ORDERS",
        "ADVANCE_WORKSHOP_STAGES",
        "MANAGE_TASKS",
        "ISSUE_CERTIFICATES",
        "MANAGE_COMPLAINTS",
        "INSPECT_ASSETS",
        "PERFORM_USAGE_INSPECTION",
        "VIEW_FILES",
        "UPLOAD_FILES",
        "DOWNLOAD_FILES",
        "SHARE_FILES",
        "VIEW_USERS",
    ],
    Staff: [
        "ADVANCE_WORKSHOP_STAGES",
        "MANAGE_TASKS",
        "VIEW_FILES",
        "UPLOAD_FILES",
    ],
    // Backward compatibility aliases
    Manager: [
        "MANAGE_JOB_ORDERS",
        "ADVANCE_WORKSHOP_STAGES",
        "MANAGE_TASKS",
        "ISSUE_CERTIFICATES",
        "MANAGE_COMPLAINTS",
        "INSPECT_ASSETS",
        "PERFORM_USAGE_INSPECTION",
        "VIEW_FILES",
        "UPLOAD_FILES",
        "DOWNLOAD_FILES",
        "SHARE_FILES",
        "VIEW_USERS",
    ],
    Cashier: [
        "CAN_VIEW_AMOUNTS",
        "VIEW_OPERATIONS_TRACKER",
        "VIEW_FILES",
        "DOWNLOAD_FILES",
    ],
    Waitress: [],
    "Bar Man": [
        "VIEW_FILES",
    ],
};

export function getRolePageDefault(pageHref: string, role?: Partial<Department> | null, roleName?: string): boolean {
    const name = role?.name || roleName || "Staff";
    if (name === "Owner") return true;

    if (role?.allowedPages && Array.isArray(role.allowedPages)) {
        return role.allowedPages.includes(pageHref);
    }
    const defaultList = DEFAULT_ROLE_PAGES[name];
    if (defaultList) {
        return defaultList.includes(pageHref);
    }
    return DEFAULT_ROLE_PAGES["Staff"]?.includes(pageHref) || false;
}

export function getRoleCanViewAmountsDefault(role?: Partial<Department> | null, roleName?: string): boolean {
    if (role?.canViewAmounts !== undefined) {
        return Boolean(role.canViewAmounts);
    }
    const name = (role?.name || roleName || "").trim().toLowerCase();
    if (name === "owner" || name === "administrator" || name === "accountant" || name === "cashier") {
        return true;
    }
    if (name === "staff" || name === "storekeeper" || name === "workshop manager" || name === "manager" || name.includes("workshop")) {
        return false;
    }
    const roleKey = role?.name || roleName || "";
    const defaultPerms = DEFAULT_ROLE_PERMISSIONS[roleKey];
    if (defaultPerms) {
        return defaultPerms.includes("CAN_VIEW_AMOUNTS");
    }
    return false;
}

export function isPageAllowedForUser(
    pageHref: string,
    user: User | null | undefined,
    role?: Department | null
): boolean {
    if (!user) return false;

    // Strict Owner-Only Access for Deleted Log (Nobody else can access it)
    if (pageHref === "/deleted-log") {
        const dept = (user.department || "").trim().toLowerCase();
        return user.isSuperAdmin === true || dept === "owner";
    }

    // Super admin, business owner, administrator, and accountant bypass page checks (full executive access)
    const userDept = (user.department || "").trim().toLowerCase();
    if (user.isSuperAdmin || userDept === "owner" || userDept === "administrator" || userDept === "accountant" || user.temp_access_given) {
        return true;
    }

    const roleName = (role?.name || user.department || "").trim().toLowerCase();
    const isStaff = userDept === "staff" || roleName === "staff";

    // Frontline staff are strictly forbidden from viewing or accessing stock movement, restocking, and full inventory
    if (isStaff && (pageHref === "/stockmovement" || pageHref === "/issuance" || pageHref === "/stock-movement" || pageHref === "/inventory")) {
        return false;
    }

    // Role-Level Access (Role is the single source of truth)
    if (role?.allowedPages && role.allowedPages.length > 0) {
        return role.allowedPages.includes(pageHref);
    }

    // Role Defaults fallback
    const defaultRoleName = user.department || "Staff";
    const defaultRolePages = DEFAULT_ROLE_PAGES[defaultRoleName];
    if (defaultRolePages) {
        return defaultRolePages.includes(pageHref);
    }

    // Direct allowedPages on user from role sync
    if (user.allowedPages && user.allowedPages.length > 0) {
        return user.allowedPages.includes(pageHref);
    }

    return DEFAULT_ROLE_PAGES["Staff"]?.includes(pageHref) || false;
}

export function hasActionPermission(
    user: Partial<User> | null | undefined,
    permission: string,
    role?: Department | null
): boolean {
    if (!user) return false;

    // Super admin, business owner, administrator, and accountant bypass permission checks (full executive privileges)
    const userDept = (user.department || "").trim().toLowerCase();
    if (user.isSuperAdmin || userDept === "owner" || userDept === "administrator" || userDept === "accountant" || user.temp_access_given) {
        return true;
    }

    const resolvedRoleName = (role?.name || user.department || "").trim().toLowerCase();
    const isStaff = userDept === "staff" || resolvedRoleName === "staff";

    // Staff cannot process stock in/out or manage stock catalog
    if (isStaff && (permission === "PROCESS_STOCK_MOVEMENT" || permission === "MANAGE_INVENTORY")) {
        return false;
    }

    if (permission === "CAN_VIEW_AMOUNTS") {
        if (role?.canViewAmounts !== undefined) return Boolean(role.canViewAmounts);
        if ((user as any).canViewAmounts !== undefined) return Boolean((user as any).canViewAmounts);
    }

    // Role document is the single source of truth
    if (role?.permissions && Array.isArray(role.permissions)) {
        return role.permissions.includes(permission);
    }

    // Direct permissions array on user from role sync
    if (user.permissions && Array.isArray(user.permissions)) {
        return user.permissions.includes(permission);
    }

    // Role Defaults fallback
    const roleName = user.department || "Staff";
    const defaultRolePerms = DEFAULT_ROLE_PERMISSIONS[roleName];
    if (defaultRolePerms) {
        return defaultRolePerms.includes(permission);
    }

    return DEFAULT_ROLE_PERMISSIONS["Staff"]?.includes(permission) || false;
}

export const allFeatures = [
    { id: 'dashboard', label: 'Dashboard', icon: Briefcase, description: 'Get an overview of your business operations.' },
    { id: 'chat', label: 'Chat', icon: MessageSquare, description: 'Real-time team communication.' },
    { id: 'job-orders', label: 'Job Orders', icon: Briefcase, description: 'Manage and track all customer job orders.' },
    { id: 'workshop', label: 'WorkFlow', icon: Wrench, description: 'Visualize and manage your production or repair process.' },
    { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning, description: 'Log and track customer complaints and callbacks.' },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList, description: 'Create, assign, and track tasks for jobs.' },
    { id: 'requests', label: 'Requests', icon: FileText, description: 'Handle internal requests for items from stock.' },
    { id: 'issuance', label: 'Issuance', icon: HandHelping, description: 'Issue items and materials based on verbal or pending approvals.' },
    { id: 'requisitions', label: 'Requisitions', icon: ShoppingCart, description: 'Create and manage purchase requisitions for new stock.' },
    { id: 'financials', label: 'Financials', icon: DollarSign, description: 'Get an overview of income and expenditures.' },
    { id: 'operations-tracker', label: 'Operations Tracker', icon: TrendingUp, description: 'Track all paid and unpaid jobs and expenses.' },
    { id: 'usage-inspection', label: 'Usage Inspection', icon: TrendingUp, description: 'Inspect and confirm item usage for accountability.' },
    { id: 'inventory', label: 'Inventory', icon: Warehouse, description: 'Full inventory management system.' },
    { id: 'quick-inventory', label: 'Daily Logs', icon: FileText, description: 'Log workshop waybills, deliveries, material intake, and operational records.' },
    { id: 'file-manager', label: 'File Manager', icon: Folder, description: 'Cloud storage for all your business documents.' },
    { id: 'client-base', label: 'Client Base', icon: Contact, description: 'Manage your customers and suppliers.' },
    { id: 'team', label: 'Team Management', icon: Users, description: 'Manage users, roles, and permissions.' },
];

