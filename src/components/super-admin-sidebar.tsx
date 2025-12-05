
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
  Building,
  LogOut,
  Settings,
  ShoppingCart,
  RefreshCw
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { useSettings } from "@/hooks/use-settings";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "./ui/tooltip";
import { IELogo } from "./ie-logo";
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
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useOnlineStatus } from "@/hooks/use-online-status";

const navItems = [
  { href: "/super-admin", icon: Building, label: "Businesses" },
  { href: "/super-admin/subscription-requests", icon: ShoppingCart, label: "Subscription Requests" },
  { href: "/super-admin/settings", icon: Settings, label: "Settings" },
];

export function SuperAdminSidebar() {
  const pathname = usePathname();
  const { loggedInUser, logout } = useSettings();
  const [isSyncing, setIsSyncing] = useState(false);
  const { toast } = useToast();
  const isOnline = useOnlineStatus();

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
    window.location.reload();
  };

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
          {navItems.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={pathname === item.href}
                  tooltip={item.label}
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
            <SidebarMenuItem>
                <SidebarMenuButton
                    onClick={handleSync}
                    disabled={!isOnline || isSyncing}
                    tooltip="Sync Data"
                >
                    <RefreshCw className={isSyncing ? "animate-spin" : ""} />
                    <span>{isSyncing ? 'Syncing...' : 'Sync Data'}</span>
                </SidebarMenuButton>
           </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
             <div className="flex items-center justify-between w-full p-2">
                <div className="flex items-center gap-2 truncate">
                    <Avatar className="h-8 w-8">
                        <AvatarImage src={loggedInUser?.avatar_url || ""} alt={loggedInUser?.name || "User"} />
                        <AvatarFallback>
                        {loggedInUser?.name?.charAt(0) || 'A'}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col text-sm truncate">
                        <span className="font-semibold truncate">{loggedInUser?.name}</span>
                        <span className="text-muted-foreground truncate">{loggedInUser?.email}</span>
                    </div>
                </div>
                <AlertDialog>
                    <Tooltip>
                        <TooltipContent>Log out</TooltipContent>
                        <TooltipTrigger asChild>
                            <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 group-data-[collapsible=icon]:hidden">
                                    <LogOut className="h-4 w-4" />
                                </Button>
                            </AlertDialogTrigger>
                        </TooltipTrigger>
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
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

    