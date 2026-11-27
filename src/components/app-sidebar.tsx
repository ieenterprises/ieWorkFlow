
"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sidebar,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarContent,
  SidebarMenuBadge,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Users,
  Settings,
  LogOut,
  Cloud,
  CloudOff,
  RefreshCw,
  Store,
  HardDrive,
  Folder,
  Briefcase,
  Warehouse,
  FileText,
  Camera,
  Wrench,
  ShoppingCart,
  MessageSquareWarning,
  Bell,
  DollarSign,
  Contact,
  TrendingUp,
  Banknote,
  FileSignature,
  ClipboardList,
  BarChart,
  BookUser,
  ClipboardCheck,
  Building2,
  MessageSquare,
  Building,
  HandHelping,
  Workflow,
  ArrowLeftRight,
  Globe,
  Trash2,
  Database,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { useSettings } from "@/hooks/use-settings";
import { type AnyPermission, isPageAllowedForUser } from "@/lib/permissions";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { useEffect, useMemo, useRef, useState } from "react";
import { IELogo } from "./ie-logo";
import { Separator } from "./ui/separator";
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
import { differenceInDays, formatDistanceToNow } from 'date-fns';

type NavItem = {
  href: string;
  icon: React.ElementType;
  label: string;
  dynamicLabelKey?: 'workshopPageTitle';
  permission?: AnyPermission | AnyPermission[];
  featureFlag?: string;
  offlineDisabled?: boolean;
  superAdminOnly?: boolean;
  ownerOnly?: boolean;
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
  { href: "/stockmovement", icon: ArrowLeftRight, label: "Stock In & Out", featureFlag: 'issuance' },
  { href: "/accountant-workflow-desk", icon: Workflow, label: "Accountant Workflow Desk" },
  { href: "/data-center", icon: Database, label: "Data Center" },
  { href: "/requisitions", icon: ShoppingCart, label: "Requisitions/Purchases Order", featureFlag: 'requisitions' },
  { href: "/general-journal-ledger", icon: BookUser, label: "General Journal Ledger", featureFlag: 'requisitions' },
  { href: "/financials", icon: DollarSign, label: "Financials", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/accounting", icon: Banknote, label: "Accounting", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/operations-account", icon: Banknote, label: "Operations Account", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/operations-tracker", icon: TrendingUp, label: "Operations Tracker", permission: "VIEW_OPERATIONS_TRACKER", featureFlag: 'operations-tracker' },
  { href: "/asset-inspection", icon: Building2, label: "Asset Inspection", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/usage-inspection", icon: ClipboardCheck, label: "Usage Inspection", permission: "PERFORM_USAGE_INSPECTION", featureFlag: 'usage-inspection' },
  { href: "/inventory", icon: Warehouse, label: "Inventory", permission: "MANAGE_INVENTORY", featureFlag: 'inventory' },
  { href: "/quick-inventory", icon: FileText, label: "Daily Logs", featureFlag: 'quick-inventory' },
  { href: "/file-manager", icon: Folder, label: "File Manager", featureFlag: 'file-manager' },
  { href: "/web-browser", icon: Globe, label: "Web Browser & Mails" },
  { href: "/client-base", icon: Contact, label: "Client Base", permission: "VIEW_CLIENT_BASE", featureFlag: 'client-base' },
  { href: "/team", icon: Users, label: "Team", permission: "MANAGE_USERS", offlineDisabled: true, featureFlag: 'team' },
  { href: "/deleted-log", icon: Trash2, label: "Deleted Log", ownerOnly: true },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isMobile, setOpenMobile } = useSidebar();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Pre-warm primary routes during browser idle time for instant sidebar navigation
  useEffect(() => {
    const coreRoutes = ['/workshop', '/job-orders', '/dashboard', '/tasks', '/requests', '/inventory'];
    const timer = window.setTimeout(() => {
      coreRoutes.forEach((route) => {
        try {
          router.prefetch(route);
        } catch {
          // ignore prefetch errors
        }
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [router]);

  const { 
    loggedInUser, 
    logout, 
    featureSettings, 
    selectedDevice, 
    workshopSettings, 
    businessProfile, 
    unreadChatCount,
    dashboardNotificationCount,
    workflowNotificationCount,
    complaintsNotificationCount,
    outOfStockCount,
    issuanceNotificationCount,
    operationsAccountNotificationCount,
    accountantWorkflowNotificationCount,
    jobOrdersNotificationCount,
    tasksNotificationCount,
    requestsNotificationCount,
    requisitionsNotificationCount,
    assetInspectionNotificationCount,
    dailyLogsNotificationCount,
    departments,
  } = useSettings();
  const isOnline = useOnlineStatus();
  const { toast } = useToast();
  const wasOffline = useRef(!isOnline);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (wasOffline.current && isOnline) {
       toast({
        title: "Back Online",
        description: "Your data has been synced with the server.",
      });
    }
    wasOffline.current = !isOnline;
  }, [isOnline, toast]);

  const subscriptionEndDate = businessProfile?.subscriptionEndDate ? new Date(businessProfile.subscriptionEndDate) : null;
  const isSubscriptionExpired = subscriptionEndDate && subscriptionEndDate < new Date();
  const daysRemaining = subscriptionEndDate ? differenceInDays(subscriptionEndDate, new Date()) : null;


  const handleLogout = async () => {
    await logout();
  };
  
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

    // Force a hard reload to fetch the latest data from the server
    window.location.reload();
  };

  const hasPermission = (item: NavItem) => {
    if (!loggedInUser) return false;
    
    // Super admin specific filtering
    if (loggedInUser.isSuperAdmin) {
      return item.superAdminOnly === true;
    }
    if (item.superAdminOnly) {
      return false; // Hide super admin items from regular users
    }

    // Regular user filtering
    if (isSubscriptionExpired) {
        return item.href === '/settings';
    }
    
    if (loggedInUser.temp_access_given || loggedInUser.department === 'Owner') {
        return true;
    }
    
    if (!item.permission) return true;

    const userPermissions = new Set(loggedInUser.permissions);
    if (Array.isArray(item.permission)) {
      return item.permission.some(p => userPermissions.has(p));
    }
    return userPermissions.has(item.permission);
  };

  const isFeatureEnabled = (featureFlag?: string) => {
    if (!featureFlag) return true; // No feature flag means it's always enabled
    if (loggedInUser?.isSuperAdmin) return true; // Super admin sees all features
    // Default to true if featureSettings is not yet loaded or the flag is not explicitly set to false
    return featureSettings[featureFlag] !== false;
  };
  
  const getDynamicLabel = (item: NavItem) => {
    if (item.dynamicLabelKey === 'workshopPageTitle') {
        return workshopSettings?.pageTitle || item.label;
    }
    return item.label;
  }

  const visibleNavItems = useMemo(() => {
    if (!loggedInUser) return [];

    if (isSubscriptionExpired && !loggedInUser.isSuperAdmin) {
        return [];
    }
    
    if (loggedInUser.isSuperAdmin) {
      return allNavItems.filter(item => item.superAdminOnly === true);
    }

    const userRole = (departments || []).find(d => d.name === loggedInUser.department);

    const isOwner = (loggedInUser.department || '').trim().toLowerCase() === 'owner' || (businessProfile?.owner_id && businessProfile.owner_id === loggedInUser.id);

    return allNavItems
      .filter(item => !item.superAdminOnly)
      .filter(item => {
        if (item.ownerOnly && !isOwner) return false;
        if (!isFeatureEnabled(item.featureFlag)) return false;
        // Double-Layer Access Control (Individual Override -> Role Allowed Pages -> Defaults)
        return isPageAllowedForUser(item.href, loggedInUser, userRole);
      })
      .map(item => ({ ...item, label: getDynamicLabel(item) }));
  }, [loggedInUser, featureSettings, workshopSettings, isSubscriptionExpired, departments, businessProfile]);
  
  const shouldShowPosInfo = loggedInUser && ['Cashier', 'Waitress', 'Bar Man'].includes(loggedInUser.department);

  const canAccessSettings = hasPermission({ permission: "MANAGE_BRANCHES" } as NavItem) || hasPermission({ permission: "MANAGE_SECURITY" } as NavItem);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <IELogo className="w-8 h-8" />
          <span className="text-xl font-bold font-headline group-data-[collapsible=icon]:hidden">ieWorkFlow</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>
          {visibleNavItems.map((item) => {
            const isDisabled = (item.offlineDisabled && !isOnline);
            
            let badgeCount = 0;
            let badgeDescription = "";
            if (item.href === '/chat') {
                badgeCount = unreadChatCount;
                badgeDescription = "unread messages";
            } else if (item.href === '/dashboard') {
                badgeCount = dashboardNotificationCount;
                badgeDescription = "pending approvals & reports assigned to you";
            } else if (item.href === '/workshop') {
                badgeCount = workflowNotificationCount;
                badgeDescription = "in-progress jobs in workshop";
            } else if (item.href === '/complaints') {
                badgeCount = complaintsNotificationCount;
                badgeDescription = "open customer complaints & callbacks";
            } else if (item.href === '/inventory') {
                badgeCount = outOfStockCount;
                badgeDescription = "out-of-stock items (quantity ≤ 0)";
            } else if (item.href === '/stock-movement' || item.href === '/stockmovement' || item.href === '/issuance') {
                badgeCount = issuanceNotificationCount;
                badgeDescription = "material requests pending stock issuance / restocking";
            } else if (item.href === '/operations-account') {
                badgeCount = operationsAccountNotificationCount;
                badgeDescription = "completed requests awaiting ledger posting";
            } else if (item.href === '/accountant-workflow-desk') {
                badgeCount = accountantWorkflowNotificationCount;
                badgeDescription = "payment credit alerts & approval alerts awaiting follow-up";
            } else if (item.href === '/job-orders') {
                badgeCount = jobOrdersNotificationCount;
                badgeDescription = "active & in-progress job orders";
            } else if (item.href === '/tasks') {
                badgeCount = tasksNotificationCount;
                badgeDescription = "open tasks assigned to you";
            } else if (item.href === '/requests') {
                badgeCount = requestsNotificationCount;
                badgeDescription = "pending & under-review requests";
            } else if (item.href === '/requisitions') {
                badgeCount = requisitionsNotificationCount;
                badgeDescription = "requisitions / POs awaiting approval";
            } else if (item.href === '/asset-inspection') {
                badgeCount = assetInspectionNotificationCount;
                badgeDescription = "situation reports pending inspection / review";
            } else if (item.href === '/quick-inventory') {
                badgeCount = dailyLogsNotificationCount;
                badgeDescription = "untreated daily log entries";
            }
            const showBadge = badgeCount > 0;
            
            const isPendingNav = pendingHref === item.href && pathname !== item.href;

            const button = (
              <SidebarMenuButton
                asChild
                isActive={pathname === item.href || isPendingNav}
                tooltip={item.label}
                disabled={isDisabled}
              >
                <Link
                  href={isDisabled ? "#" : item.href}
                  prefetch={!isDisabled}
                  aria-disabled={isDisabled}
                  tabIndex={isDisabled ? -1 : undefined}
                  title={showBadge ? `${item.label} (${badgeCount} ${badgeDescription})` : item.label}
                  className={isDisabled ? "pointer-events-none" : ""}
                  onClick={() => {
                    if (isDisabled) return;
                    if (pathname !== item.href) {
                      setPendingHref(item.href);
                    }
                    if (isMobile) {
                      setOpenMobile(false);
                    }
                  }}
                >
                  {isPendingNav ? <RefreshCw className="animate-spin" /> : <item.icon />}
                  <span>{item.label}</span>
                </Link>
              </SidebarMenuButton>
            );

            return (
              <SidebarMenuItem key={item.href}>
                {isDisabled ? (
                  <Tooltip>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="right" align="center">
                      <p>Internet connection required</p>
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  button
                )}
                {showBadge && (
                  <SidebarMenuBadge>
                    {badgeCount}
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            );
          })}
           {!loggedInUser?.isSuperAdmin && (
             <SidebarMenuItem>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <SidebarMenuButton
                            onClick={handleSync}
                            disabled={!isOnline || isSyncing}
                        >
                            <RefreshCw className={isSyncing ? "animate-spin" : ""} />
                            <span>{isSyncing ? 'Syncing...' : 'Sync Data'}</span>
                        </SidebarMenuButton>
                    </TooltipTrigger>
                    {!isOnline && (
                        <TooltipContent side="right" align="center">
                            You are offline. Connect to the internet to sync.
                        </TooltipContent>
                    )}
                </Tooltip>
             </SidebarMenuItem>
           )}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          {canAccessSettings && (
             <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={pathname === "/settings"} tooltip="Settings">
                    <Link href="/settings">
                        <Settings />
                        <span>Settings</span>
                    </Link>
                </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
             <div className="flex flex-col w-full p-2 gap-2">
                 {!loggedInUser?.isSuperAdmin && (
                    <div className={`group-data-[collapsible=icon]:hidden p-2 text-xs text-center rounded-md ${
                        isSubscriptionExpired ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
                    }`}>
                        {isSubscriptionExpired ? (
                            <span>Subscription Expired</span>
                        ) : daysRemaining !== null ? (
                            <span>
                                {daysRemaining > 0 ? `${daysRemaining} day(s) remaining` : 'Expires today'}
                            </span>
                        ) : null}
                    </div>
                 )}
                {!isOnline && (
                  <div className="group-data-[collapsible=icon]:hidden p-2 text-xs text-center bg-yellow-100 text-yellow-800 rounded-md flex items-center justify-center gap-2">
                    <CloudOff className="h-4 w-4" />
                    <span>You’re offline—actions will sync automatically.</span>
                  </div>
                )}
                <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2 truncate">
                        <Avatar className="h-8 w-8">
                            <AvatarImage src={loggedInUser?.avatar_url || "https://placehold.co/100x100.png"} alt={loggedInUser?.name || "User"} data-ai-hint="person portrait" />
                            <AvatarFallback>
                            {loggedInUser?.name?.charAt(0) || 'A'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col text-sm truncate">
                            <span className="font-semibold truncate">{loggedInUser?.name}</span>
                            <span className="text-muted-foreground truncate">{loggedInUser?.email}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Tooltip>
                        <TooltipTrigger asChild>
                            <div className="group-data-[collapsible=icon]:hidden">
                            {isOnline ? (
                                <Cloud className="h-5 w-5 text-green-500" />
                            ) : (
                                <CloudOff className="h-5 w-5 text-muted-foreground" />
                            )}
                            </div>
                        </TooltipTrigger>
                        <TooltipContent side="top" align="center">
                            {isOnline ? "Online" : "Offline Mode"}
                        </TooltipContent>
                        </Tooltip>
                        <AlertDialog>
                          <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="inline-block group-data-[collapsible=icon]:hidden">
                                    <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!isOnline}>
                                            <LogOut className="h-4 w-4" />
                                        </Button>
                                    </AlertDialogTrigger>
                                </div>
                            </TooltipTrigger>
                            {!isOnline && <TooltipContent side="top" align="center"><p>Internet connection required to log out</p></TooltipContent>}
                          </Tooltip>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Are you sure you want to log out?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will end your current session and you will be returned to the sign-in screen.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={handleLogout}>Confirm Logout</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                    </div>
                </div>
                {shouldShowPosInfo && selectedDevice && (
                  <>
                    <Separator className="group-data-[collapsible=icon]:hidden" />
                    <div className="space-y-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                        {selectedDevice && (
                           <div className="flex items-center gap-2">
                                <HardDrive className="h-3 w-3" />
                                <span className="truncate">Device: {selectedDevice.name}</span>
                           </div>
                        )}
                    </div>
                  </>
                )}
             </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
