
"use client";

import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { RefreshCw, Loader2, Menu } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { NavigationModal } from "./navigation-modal";

type PageHeaderProps = {
  title: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
};

export function PageHeader({ title, description, className, children }: PageHeaderProps) {
    const [isSyncing, setIsSyncing] = useState(false);
    const [isNavModalOpen, setIsNavModalOpen] = useState(false);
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
            <Button onClick={() => setIsNavModalOpen(true)} variant="outline" size="sm">
                <Menu className="mr-2 h-4 w-4" />
                Menu
            </Button>
            <Button onClick={handleSync} variant="outline" size="sm" disabled={isSyncing}>
                {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Sync Data
            </Button>
        </div>
    </div>
    <NavigationModal open={isNavModalOpen} onOpenChange={setIsNavModalOpen} />
    </>
  );
}
