"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { useSettings } from "@/hooks/use-settings";
import { ShieldAlert, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NavigationModal } from "@/components/navigation-modal";

function SuperAdminLayoutContent({ children }: { children: React.ReactNode }) {
  const { loggedInUser, loadingUser, logout } = useSettings();
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);
  const [isNavModalOpen, setIsNavModalOpen] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !loadingUser) {
        if (!loggedInUser) {
            router.push("/sign-in");
        } else if (!loggedInUser.isSuperAdmin) {
            router.push("/dashboard");
        }
    }
  }, [loggedInUser, loadingUser, router, isClient]);

  if (loadingUser || !isClient || !loggedInUser) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <p>Loading Super Admin Dashboard...</p>
      </div>
    );
  }

  if (!loggedInUser.isSuperAdmin) {
      return (
         <div className="flex h-screen w-full items-center justify-center">
            <div className="text-center p-8 rounded-lg border bg-card text-card-foreground shadow-lg">
                <ShieldAlert className="mx-auto h-12 w-12 text-destructive mb-4" />
                <h2 className="text-2xl font-bold">Access Denied</h2>
                <p className="text-muted-foreground mt-2">You do not have permission to view this page.</p>
                <Button onClick={() => router.push('/dashboard')} className="mt-6">Go to Dashboard</Button>
            </div>
        </div>
      )
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <div className="flex flex-1">
        <SidebarInset>
            <header className="sticky top-0 z-40 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
                <SidebarTrigger />
                <div className="ml-auto flex items-center gap-2">
                    <Button variant="ghost" size="icon" onClick={() => setIsNavModalOpen(true)}>
                        <Menu className="h-5 w-5" />
                    </Button>
                </div>
            </header>
            <main className="relative p-4 sm:p-6 lg:p-8">
                {children}
            </main>
        </SidebarInset>
      </div>
      <NavigationModal open={isNavModalOpen} onOpenChange={setIsNavModalOpen} />
    </SidebarProvider>
  );
}

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SuperAdminLayoutContent>{children}</SuperAdminLayoutContent>;
}
