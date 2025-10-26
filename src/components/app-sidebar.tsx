

"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Sidebar,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarContent,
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
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { useSettings } from "@/hooks/use-settings";
import type { AnyPermission } from "@/lib/permissions";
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
  tempAccessAware?: boolean;
};

const allNavItems: NavItem[] = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard", featureFlag: 'dashboard' },
  { href: "/job-orders", icon: Briefcase, label: "Job Orders", featureFlag: 'job-orders' },
  { href: "/workshop", icon: Wrench, label: "WorkFlow", dynamicLabelKey: 'workshopPageTitle', featureFlag: 'workshop' },
  { href: "/complaints", icon: MessageSquareWarning, label: "Complaints", featureFlag: 'complaints' },
  { href: "/requests", icon: FileText, label: "Requests", featureFlag: 'requests' },
  { href: "/requisitions", icon: ShoppingCart, label: "Requisitions", featureFlag: 'requisitions' },
  { href: "/financials", icon: DollarSign, label: "Financials", permission: "VIEW_FINANCIALS", featureFlag: 'financials' },
  { href: "/operations-tracker", icon: TrendingUp, label: "Operations Tracker", permission: "VIEW_OPERATIONS_TRACKER", featureFlag: 'operations-tracker' },
  { href: "/inventory", icon: Warehouse, label: "Inventory", featureFlag: 'inventory' },
  { href: "/quick-inventory", icon: Camera, label: "Quick Add", featureFlag: 'quick-inventory' },
  { href: "/file-manager", icon: Folder, label: "File Manager", featureFlag: 'file-manager' },
  { href: "/client-base", icon: Contact, label: "Client Base", permission: "VIEW_CLIENT_BASE", featureFlag: 'client-base' },
  { href: "/team", icon: Users, label: "Team", permission: "MANAGE_USERS", offlineDisabled: true, featureFlag: 'team' },
];

export function AppSidebar() {
  const pathname = usePathname();
  const { loggedInUser, logout, featureSettings, selectedDevice, workshopSettings, businessProfile } = useSettings();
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

    // The owner can see everything unless the subscription is expired,
    // in which case they can only see the settings page to re-subscribe.
    if (loggedInUser.department === 'Owner') {
        if (isSubscriptionExpired) {
            return item.href === '/settings';
        }
        return true;
    }
    
    // For non-owners, if the subscription is expired, they can't see anything.
    if (isSubscriptionExpired) {
        return false;
    }

    // Grant access if temporary access flag is set for aware items
    if (item.tempAccessAware && loggedInUser.temp_access_given) {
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
    if (loggedInUser?.department === 'Staff') {
        const staffPages = ['/dashboard', '/workshop', '/complaints', '/requests'];
        return allNavItems
            .filter(item => staffPages.includes(item.href) && isFeatureEnabled(item.featureFlag) && !isSubscriptionExpired)
            .map(item => ({ ...item, label: getDynamicLabel(item) }));
    }

    return allNavItems
      .filter(item => hasPermission(item) && isFeatureEnabled(item.featureFlag))
      .map(item => ({ ...item, label: getDynamicLabel(item) }));
  }, [loggedInUser, featureSettings, workshopSettings, isSubscriptionExpired]);
  
  const shouldShowPosInfo = loggedInUser && ['Cashier', 'Waitress', 'Bar Man'].includes(loggedInUser.department);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <IELogo className="w-8 h-8" />
          <span className="text-xl font-bold font-headline">ieWorkFlow</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>
          {visibleNavItems.map((item) => {
            const isDisabled = (item.offlineDisabled && !isOnline) || (isSubscriptionExpired && loggedInUser?.department !== 'Owner');
            const button = (
              <SidebarMenuButton
                asChild
                isActive={pathname === item.href}
                tooltip={item.label}
                disabled={isDisabled}
              >
                <Link href={isDisabled ? "#" : item.href} aria-disabled={isDisabled} tabIndex={isDisabled ? -1 : undefined} className={isDisabled ? "pointer-events-none" : ""}>
                  <item.icon />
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
                      <p>{isSubscriptionExpired ? "Subscription Expired" : "Internet connection required"}</p>
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  button
                )}
              </SidebarMenuItem>
            );
          })}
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
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          {(hasPermission({ permission: "MANAGE_BRANCHES" } as NavItem) || hasPermission({ permission: "MANAGE_SECURITY" } as NavItem)) && (
             <SidebarMenuItem>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="w-full">
                      <SidebarMenuButton asChild isActive={pathname === "/settings"} tooltip="Settings" disabled={!isOnline && isSubscriptionExpired && loggedInUser?.department !== 'Owner'}>
                          <Link href={!isOnline ? "#" : "/settings"} aria-disabled={!isOnline} tabIndex={!isOnline ? -1 : undefined} className={!isOnline ? "pointer-events-none" : ""}>
                              <Settings />
                              <span>Settings</span>
                          </Link>
                      </SidebarMenuButton>
                    </div>
                  </TooltipTrigger>
                  {!isOnline && <TooltipContent side="top" align="center"><p>Internet connection required</p></TooltipContent>}
                </Tooltip>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
             <div className="flex flex-col w-full p-2 gap-2">
                 <div className="group-data-[collapsible=icon]:hidden p-2 text-xs text-center rounded-md 
                    ${isSubscriptionExpired ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}
                 ">
                    {isSubscriptionExpired ? (
                        <span>Subscription Expired</span>
                    ) : daysRemaining !== null ? (
                        <span>
                            {daysRemaining > 0 ? `${daysRemaining} day(s) remaining` : 'Expires today'}
                        </span>
                    ) : null}
                 </div>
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
                            {loggedInUser?.name?.charAt(0) || 'U'}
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
