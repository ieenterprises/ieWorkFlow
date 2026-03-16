
import { Briefcase, MessageSquareWarning, FileText, ShoppingCart, DollarSign, TrendingUp, Warehouse, Camera, Folder, Contact, Users, Settings, Wrench, MessageSquare, HandHelping } from 'lucide-react';

export const fileManagementPermissions = {
    VIEW_FILES: { label: "View all files and folders" },
    UPLOAD_FILES: { label: "Upload files" },
    DOWNLOAD_FILES: { label: "Download files" },
    DELETE_FILES: { label: "Delete files and folders" },
    RENAME_FILES: { label: "Rename files and folders" },
    MOVE_FILES: { label: "Move files and folders" },
    SHARE_FILES: { label: "Share files with external users" },
    APPROVE_DOCUMENTS: { label: "Approve documents in a workflow" },
    MANAGE_WORKFLOWS: { label: "Create and manage approval workflows" },
};

export const teamManagementPermissions = {
    VIEW_USERS: { label: "View all users and their departments" },
    MANAGE_USERS: { label: "Add, edit, and remove users" },
    VIEW_DEPARTMENTS: { label: "View departments and their permissions" },
    MANAGE_DEPARTMENTS: { label: "Create, edit, and delete departments" },
    BULK_DELETE_RECORDS: { label: "Bulk delete records across the app" },
};

export const settingsPermissions = {
    MANAGE_BRANCHES: { label: "Manage branches" },
    MANAGE_BILLING: { label: "Manage billing and subscription" },
    MANAGE_SECURITY: { label: "Manage security settings (e.g., access codes)" },
};

export const pageAccessPermissions = {
    VIEW_FINANCIALS: { label: "View Financials page" },
    VIEW_OPERATIONS_TRACKER: { label: "View Operations Tracker page" },
    VIEW_CLIENT_BASE: { label: "View Client Base page" },
    PERFORM_USAGE_INSPECTION: { label: "Perform Usage Inspection" },
};

export const inventoryPermissions = {
    MANAGE_INVENTORY: { label: "Access Inventory and Quick Inventory pages" },
};

export type FileManagementPermission = keyof typeof fileManagementPermissions;
export type TeamManagementPermission = keyof typeof teamManagementPermissions;
export type SettingsPermission = keyof typeof settingsPermissions;
export type PageAccessPermission = keyof typeof pageAccessPermissions;
export type InventoryPermission = keyof typeof inventoryPermissions;


export type AnyPermission = FileManagementPermission | TeamManagementPermission | SettingsPermission | PageAccessPermission | InventoryPermission;
    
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
    { id: 'quick-inventory', label: 'Quick Inventory', icon: Camera, description: 'Quickly add items to inventory using a camera.' },
    { id: 'file-manager', label: 'File Manager', icon: Folder, description: 'Cloud storage for all your business documents.' },
    { id: 'client-base', label: 'Client Base', icon: Contact, description: 'Manage your customers and suppliers.' },
    { id: 'team', label: 'Team Management', icon: Users, description: 'Manage users, roles, and permissions.' },
];

import { ClipboardList } from 'lucide-react';
