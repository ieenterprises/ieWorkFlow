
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
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { useSettings } from "@/hooks/use-settings";
import { Tooltip } from "./ui/tooltip";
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

const navItems = [
  { href: "/super-admin", icon: Building, label: "Businesses" },
  { href: "/super-admin/subscription-requests", icon: ShoppingCart, label: "Subscription Requests" },
];

export function SuperAdminSidebar() {
  const pathname = usePathname();
  const { loggedInUser, logout } = useSettings();

  const handleLogout = async () => {
    await logout();
  };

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
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === "/super-admin/settings"} tooltip="Settings">
              <Link href="/super-admin/settings">
                <Settings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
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
                        <Tooltip>
                          <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 group-data-[collapsible=icon]:hidden">
                                  <LogOut className="h-4 w-4" />
                              </Button>
                          </AlertDialogTrigger>
                        </Tooltip>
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
