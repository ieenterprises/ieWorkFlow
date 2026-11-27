
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { PosProvider } from "@/hooks/use-pos";
import { SettingsProvider, useSettings } from "@/hooks/use-settings";
import { ShieldAlert, Plus, Minus, Search, ListTodo, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TodoSidebar } from "@/components/todo-sidebar";
import { NavigationModal } from "@/components/navigation-modal";

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { loggedInUser, businessProfile, loadingUser, logout, zoomLevel, zoomIn, zoomOut, resetZoom } = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const [isClient, setIsClient] = useState(false);
  const [isTodoOpen, setIsTodoOpen] = useState(false);
  const [isNavModalOpen, setIsNavModalOpen] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  // Ensure Radix Dialog / DropdownMenu transitions never leave document.body unclickable across page navigations
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const clearStuckPointerEvents = () => {
      if (document.body.style.pointerEvents === 'none') {
        const hasOpenModal = document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
        if (!hasOpenModal) {
          document.body.style.pointerEvents = '';
        }
      }
    };
    clearStuckPointerEvents();
    const timer = window.setTimeout(clearStuckPointerEvents, 150);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const isSuperAdminPage = pathname.startsWith('/super-admin');

  useEffect(() => {
    if (isClient && !loadingUser) {
      if (!loggedInUser) {
        router.push("/sign-in");
      } else if (loggedInUser.isSuperAdmin && !isSuperAdminPage) {
        router.replace('/super-admin');
      } else if (!loggedInUser.isSuperAdmin && isSuperAdminPage) {
        router.replace('/dashboard');
      }
    }
  }, [loggedInUser, loadingUser, router, isClient, isSuperAdminPage, pathname]);

  if (pathname.startsWith('/super-admin')) {
    return <>{children}</>;
  }

  if (loadingUser || !isClient || !loggedInUser) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <p>Loading...</p>
      </div>
    );
  }

  const subscriptionEndDate = businessProfile?.subscriptionEndDate ? new Date(businessProfile.subscriptionEndDate) : null;
  const isSubscriptionExpired = subscriptionEndDate && subscriptionEndDate < new Date();
  
  const canAccessCurrentPage = pathname === '/settings';
  const showLockScreen = isSubscriptionExpired && !canAccessCurrentPage;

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
                    <Button variant="ghost" size="icon" onClick={() => setIsTodoOpen(true)}>
                        <ListTodo className="h-5 w-5" />
                    </Button>
                </div>
            </header>
            <div 
              className="relative p-4 sm:p-6 lg:p-8" 
              style={{ zoom: zoomLevel }}
            >
                {showLockScreen && (
                  <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                    <div className="text-center p-8 rounded-lg border bg-card text-card-foreground shadow-lg">
                      <ShieldAlert className="mx-auto h-12 w-12 text-destructive mb-4" />
                      <h2 className="text-2xl font-bold">Subscription Expired</h2>
                      {loggedInUser.department === 'Owner' ? (
                         <>
                            <p className="text-muted-foreground mt-2">Your subscription has expired. Please renew to continue using the application.</p>
                            <Button onClick={() => router.push('/settings')} className="mt-6">Go to Settings</Button>
                         </>
                      ) : (
                         <>
                            <p className="text-muted-foreground mt-2">Please contact your administrator to renew your subscription.</p>
                            <Button onClick={logout} className="mt-6">Sign Out</Button>
                         </>
                      )}
                    </div>
                  </div>
                )}
                {children}
            </div>

            <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2">
                <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={zoomIn}><Plus/></Button>
                <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={resetZoom}><Search/></Button>
                <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={zoomOut}><Minus/></Button>
            </div>
        </SidebarInset>
        <TodoSidebar open={isTodoOpen} onOpenChange={setIsTodoOpen} />
      </div>
      <NavigationModal open={isNavModalOpen} onOpenChange={setIsNavModalOpen} />
    </SidebarProvider>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SettingsProvider>
      <PosProvider>
        <AppLayoutContent>{children}</AppLayoutContent>
      </PosProvider>
    </SettingsProvider>
  );
}
