
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/hooks/use-settings";
import type { AnyPermission } from "@/lib/permissions";
import { LayoutDashboard, Users, Settings, Folder, Briefcase, Warehouse, FileText, Camera, Wrench, ShoppingCart, MessageSquareWarning, Bell, DollarSign, Contact, TrendingUp, Banknote, FileSignature, ClipboardList, BarChart, BookUser, ClipboardCheck, Building2, MessageSquare, RefreshCw, Loader2, Building, Star, LogOut, HandHelping } from "lucide-react";
import { ScrollArea } from "./ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useOnlineStatus } from "@/hooks/use-online-status";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";


type NavItem = {
  href: string;
  icon: React.ElementType;
  label: string;
  dynamicLabelKey?: 'workshopPageTitle';
  permission?: AnyPermission | AnyPermission[];
  featureFlag?: string;
  superAdminOnly?: boolean;
};

const allNavItems: NavItem[] = [
  // Super Admin Items
  { href: "/super-admin", icon: Building, label: "Businesses", superAdminOnly: true },
  { href: "/super-admin/subscription-requests", icon: ShoppingCart, label: "Subscription Requests", superAdminOnly: true },
  { href: "/super-admin/settings", icon: Settings, label: "Platform Settings", superAdminOnly: true },

  // Regular User Items
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard", featureFlag: 'dashboard' },
  { href: "/chat", icon: MessageSquare, label: "Chat", featureFlag: 'chat' },
  { href: "/job-orders", icon: Briefcase, label: "Job Orders", featureFlag: 'job-orders' },
  { href: "/workshop", icon: Wrench, label: "WorkFlow", dynamicLabelKey: 'workshopPageTitle', featureFlag: 'workshop' },
  { href: "/tasks", icon: ClipboardList, label: "Tasks", featureFlag: 'tasks' },
  { href: "/work-performance", icon: BarChart, label: "Work Performance", featureFlag: 'work-performance' },
  { href: "/certificate", icon: FileSignature, label: "Certificate", featureFlag: 'certificate' },
  { href: "/complaints", icon: MessageSquareWarning, label: "Complaints", featureFlag: 'complaints' },
  { href: "/requests", icon: FileText, label: "Requests", featureFlag: 'requests' },
  { href: "/issuance", icon: HandHelping, label: "Issuance", featureFlag: 'issuance' },
  { href: "/requisitions", icon: ShoppingCart, label: "Requisitions/Purchases Order", featureFlag: 'requisitions' },
  { href: "/general-journal-ledger", icon: BookUser, label: "General Journal Ledger", featureFlag: 'requisitions' },
  { href: "/financials", icon: DollarSign, label: "Financials", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/accounting", icon: Banknote, label: "Accounting", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/operations-account", icon: Banknote, label: "Operations Account", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/operations-tracker", icon: TrendingUp, label: "Operations Tracker", permission: "VIEW_OPERATIONS_TRACKER", featureFlag: 'operations-tracker' },
  { href: "/asset-inspection", icon: Building2, label: "Asset Inspection", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/usage-inspection", icon: ClipboardCheck, label: "Usage Inspection", permission: "PERFORM_USAGE_INSPECTION", featureFlag: 'usage-inspection' },
  { href: "/inventory", icon: Warehouse, label: "Inventory", permission: "MANAGE_INVENTORY", featureFlag: 'inventory' },
  { href: "/quick-inventory", icon: Camera, label: "Quick Add", featureFlag: 'quick-inventory' },
  { href: "/file-manager", icon: Folder, label: "File Manager", featureFlag: 'file-manager' },
  { href: "/client-base", icon: Contact, label: "Client Base", permission: "VIEW_CLIENT_BASE", featureFlag: 'client-base' },
  { href: "/team", icon: Users, label: "Team", permission: "MANAGE_USERS", featureFlag: 'team' },
];

export function NavigationModal({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const { 
    loggedInUser, 
    featureSettings, 
    workshopSettings, 
    businessProfile, 
    logout,
    unreadChatCount,
    dashboardNotificationCount,
    workflowNotificationCount,
    complaintsNotificationCount,
    outOfStockCount,
    issuanceNotificationCount,
    fileManagerNotificationCount,
    operationsAccountNotificationCount
  } = useSettings();
  const [isSyncing, setIsSyncing] = useState(false);
  const { toast } = useToast();
  const isOnline = useOnlineStatus();

  const subscriptionEndDate = businessProfile?.subscriptionEndDate ? new Date(businessProfile.subscriptionEndDate) : null;
  const isSubscriptionExpired = subscriptionEndDate && subscriptionEndDate < new Date();

  const handleSync = () => {
      if (!isOnline) {
        toast({ title: "Offline", description: "You must be online to sync data.", variant: "destructive" });
        return;
      }
      setIsSyncing(true);
      toast({
        title: "Syncing Data...",
        description: "Refreshing the application with the latest data.",
      });

      window.location.reload();
  };
  
  const handleLogout = async () => {
    await logout();
    onOpenChange(false);
  };

  const hasPermission = (item: NavItem) => {
    if (!loggedInUser) return false;

    // Logic for Super Admin
    if (loggedInUser.isSuperAdmin) {
      return item.superAdminOnly === true;
    }
    
    // Hide super admin pages from regular users
    if (item.superAdminOnly) {
      return false;
    }

    if (isSubscriptionExpired) return item.href === '/settings';
    if (loggedInUser.temp_access_given || loggedInUser.department === 'Owner') return true;
    if (!item.permission) return true;
    
    const userPermissions = new Set(loggedInUser.permissions);
    if (Array.isArray(item.permission)) {
      return item.permission.some(p => userPermissions.has(p));
    }
    return userPermissions.has(item.permission);
  };

  const isFeatureEnabled = (featureFlag?: string) => {
    if (!featureFlag) return true;
    if (loggedInUser?.isSuperAdmin) return true; // Super admin sees all features in their section
    return featureSettings[featureFlag!] !== false;
  };
  
  const getDynamicLabel = (item: NavItem) => {
    if (item.dynamicLabelKey === 'workshopPageTitle') {
        return workshopSettings?.pageTitle || item.label;
    }
    return item.label;
  };

  const visibleNavItems = useMemo(() => {
    if (!loggedInUser) return [];

    if (isSubscriptionExpired && !loggedInUser.isSuperAdmin) {
        return [];
    }
    
    if (loggedInUser.department === 'Staff' && !loggedInUser.isSuperAdmin) {
        const staffPages = ['/dashboard', '/workshop', '/complaints', '/requests', '/chat', '/quick-inventory', '/issuance'];
        return allNavItems
            .filter(item => (staffPages.includes(item.href) || (loggedInUser.temp_access_given)) && isFeatureEnabled(item.featureFlag) && !item.superAdminOnly)
            .map(item => ({ ...item, label: getDynamicLabel(item) }));
    }

    return allNavItems
      .filter(item => hasPermission(item) && isFeatureEnabled(item.featureFlag))
      .map(item => ({ ...item, label: getDynamicLabel(item) }));
  }, [loggedInUser, featureSettings, workshopSettings, isSubscriptionExpired]);
  
  const canAccessSettings = !loggedInUser?.isSuperAdmin && (hasPermission({ permission: "MANAGE_BRANCHES" } as NavItem) || hasPermission({ permission: "MANAGE_SECURITY" } as NavItem));


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xs flex flex-col h-full max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Navigation</DialogTitle>
          <DialogDescription>Quickly jump to any page in the application.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full pr-4">
            <div className="grid gap-2 py-4">
              {visibleNavItems.map(item => {
                let badgeCount = 0;
                if (item.href === '/chat') {
                    badgeCount = unreadChatCount;
                } else if (item.href === '/dashboard') {
                    badgeCount = dashboardNotificationCount;
                } else if (item.href === '/workshop') {
                    badgeCount = workflowNotificationCount;
                } else if (item.href === '/complaints') {
                    badgeCount = complaintsNotificationCount;
                } else if (item.href === '/inventory') {
                    badgeCount = outOfStockCount;
                } else if (item.href === '/issuance') {
                    badgeCount = issuanceNotificationCount;
                } else if (item.href === '/file-manager') {
                    badgeCount = fileManagerNotificationCount;
                } else if (item.href === '/operations-account') {
                    badgeCount = operationsAccountNotificationCount;
                }
                const showBadge = badgeCount > 0;
                
                return (
                  <Button
                    key={item.href}
                    variant={pathname === item.href ? "secondary" : "ghost"}
                    className="justify-start"
                    asChild
                  >
                    <Link href={item.href} onClick={() => onOpenChange(false)}>
                      <item.icon className="mr-2 h-4 w-4" />
                      <span className="flex-1">{item.label}</span>
                       {showBadge && (
                          <span className="ml-auto bg-primary text-primary-foreground text-xs font-bold px-2 py-0.5 rounded-full">
                              {badgeCount}
                          </span>
                      )}
                    </Link>
                  </Button>
                )
              })}
              {canAccessSettings && (
                 <Button
                  variant={pathname === "/settings" ? "secondary" : "ghost"}
                  className="justify-start"
                  asChild
                >
                  <Link href="/settings" onClick={() => onOpenChange(false)}>
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </Button>
              )}
            </div>
          </ScrollArea>
        </div>
        <DialogFooter className="flex-col gap-2">
            <Button onClick={handleSync} variant="outline" size="sm" className="w-full" disabled={isSyncing}>
                {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Sync Data
            </Button>
            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm" className="w-full">
                        <LogOut className="mr-2 h-4 w-4" />
                        Log Out
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will end your current session and you will be returned to the sign-in screen.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleLogout}>Log Out</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
