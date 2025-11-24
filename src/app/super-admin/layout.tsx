
"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { SettingsProvider } from "@/hooks/use-settings";

export default function SuperAdminAuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SettingsProvider>
      <div className="flex min-h-screen items-center justify-center bg-secondary/50 p-4 sm:p-8">
        <div className="relative w-full max-w-sm">
           <div className="absolute -top-16 left-0 flex gap-2">
                <Button variant="outline" size="sm" asChild>
                    <Link href="/">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Home
                    </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Refresh
                </Button>
            </div>
            {children}
        </div>
      </div>
    </SettingsProvider>
  );
}
