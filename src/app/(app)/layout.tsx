

"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { PosProvider } from "@/hooks/use-pos";
import { SettingsProvider, useSettings } from "@/hooks/use-settings";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { loggedInUser, businessProfile, loadingUser, logout } = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !loadingUser && !loggedInUser) {
      router.push("/sign-in");
    }
    if (isClient && !loadingUser && loggedInUser?.isSuperAdmin && !pathname.startsWith('/super-admin')) {
        router.push('/super-admin');
    }
  }, [loggedInUser, loadingUser, router, isClient, pathname]);
  
  // Conditionally render layout for special pages
  if (pathname === '/pdf-viewer' || pathname.startsWith('/super-admin')) {
    return <>{children}</>;
  }

  if (loadingUser || !isClient) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <p>Loading...</p>
      </div>
    );
  }

  if (!loggedInUser) {
    return null; // or a redirect component
  }

  const subscriptionEndDate = businessProfile?.subscriptionEndDate ? new Date(businessProfile.subscriptionEndDate) : null;
  const isSubscriptionExpired = subscriptionEndDate && subscriptionEndDate < new Date();

  
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-40 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6 md:hidden">
          <SidebarTrigger />
        </header>
        <div className="relative p-4 sm:p-6 lg:p-8">
            {isSubscriptionExpired && (
              <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                <div className="text-center p-8 rounded-lg border bg-card text-card-foreground shadow-lg">
                  <ShieldAlert className="mx-auto h-12 w-12 text-destructive mb-4" />
                  <h2 className="text-2xl font-bold">Subscription Expired</h2>
                  <p className="text-muted-foreground mt-2">Please contact your administrator to renew your subscription.</p>
                  <Button onClick={logout} className="mt-6">Sign Out</Button>
                </div>
              </div>
            )}
            {children}
        </div>
      </SidebarInset>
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

    