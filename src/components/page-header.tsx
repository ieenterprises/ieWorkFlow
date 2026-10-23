
"use client";

import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { RefreshCw, Loader2, Menu } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useOnlineStatus } from "@/hooks/use-online-status";

type PageHeaderProps = {
  title: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
};

export function PageHeader({ title, description, className, children }: PageHeaderProps) {
    const [isSyncing, setIsSyncing] = useState(false);
    const { toast } = useToast();
    const isOnline = useOnlineStatus();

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
    <>
    <div className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4", className)}>
        <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight font-headline">{title}</h1>
            {description && <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 sm:line-clamp-none">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
            {children}
            <Button onClick={handleSync} variant="outline" size="sm" disabled={isSyncing} title="Sync Data" className="h-8 px-2.5 sm:px-3 text-xs">
                {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-0 sm:mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 mr-0 sm:mr-1.5" />}
                <span className="hidden sm:inline">Sync Data</span>
            </Button>
        </div>
    </div>
    </>
  );
}
