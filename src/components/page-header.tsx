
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
    <div className={cn("flex items-start justify-between", className)}>
        <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight font-headline">{title}</h1>
            {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
            {children}
            <Button onClick={handleSync} variant="outline" size="sm" disabled={isSyncing} title="Sync Data">
                {isSyncing ? <Loader2 className="h-4 w-4 animate-spin mr-0 lg:mr-2" /> : <RefreshCw className="h-4 w-4 mr-0 lg:mr-2" />}
                <span className="hidden lg:inline">Sync Data</span>
            </Button>
        </div>
    </div>
    </>
  );
}
