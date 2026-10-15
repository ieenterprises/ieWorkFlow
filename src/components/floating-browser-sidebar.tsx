"use client";

import React, { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Settings,
  Folder,
  Briefcase,
  Warehouse,
  FileText,
  Wrench,
  ShoppingCart,
  DollarSign,
  Contact,
  TrendingUp,
  Banknote,
  ClipboardList,
  ClipboardCheck,
  Building2,
  MessageSquare,
  Workflow,
  ArrowLeftRight,
  Globe,
  X,
  ChevronRight,
  Home,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Search,
  ExternalLink,
  Menu,
  BarChart,
  FileSignature,
  MessageSquareWarning,
  BookUser,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { IELogo } from "@/components/ie-logo";

interface FloatingBrowserSidebarProps {
  currentUrl?: string;
  onNavigateUrl?: (url: string) => void;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onReload?: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onCloseBrowser?: () => void;
  isBrowserActive?: boolean;
}

export function FloatingBrowserSidebar({
  currentUrl,
  onNavigateUrl,
  onGoBack,
  onGoForward,
  onReload,
  canGoBack,
  canGoForward,
  onCloseBrowser,
  isBrowserActive = false,
}: FloatingBrowserSidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const router = useRouter();
  const pathname = usePathname();

  const allNavLinks = [
    { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard", badge: null },
    { href: "/chat", icon: MessageSquare, label: "Chat", badge: null },
    { href: "/job-orders", icon: Briefcase, label: "Job Orders", badge: null },
    { href: "/workshop", icon: Wrench, label: "WorkFlow", badge: null },
    { href: "/tasks", icon: ClipboardList, label: "Tasks", badge: null },
    { href: "/work-performance", icon: BarChart, label: "Work Performance", badge: null },
    { href: "/certificate", icon: FileSignature, label: "Certificate", badge: null },
    { href: "/complaints", icon: MessageSquareWarning, label: "Complaints", badge: null },
    { href: "/requests", icon: FileText, label: "Requests", badge: null },
    { href: "/stockmovement", icon: ArrowLeftRight, label: "Stock In & Out", badge: null },
    { href: "/accountant-workflow-desk", icon: Workflow, label: "Accountant Desk", badge: null },
    { href: "/requisitions", icon: ShoppingCart, label: "Requisitions", badge: null },
    { href: "/general-journal-ledger", icon: BookUser, label: "Journal Ledger", badge: null },
    { href: "/financials", icon: DollarSign, label: "Financials", badge: null },
    { href: "/accounting", icon: Banknote, label: "Accounting", badge: null },
    { href: "/operations-account", icon: Banknote, label: "Operations Account", badge: null },
    { href: "/operations-tracker", icon: TrendingUp, label: "Operations Tracker", badge: null },
    { href: "/asset-inspection", icon: Building2, label: "Asset Inspection", badge: null },
    { href: "/usage-inspection", icon: ClipboardCheck, label: "Usage Inspection", badge: null },
    { href: "/inventory", icon: Warehouse, label: "Inventory", badge: null },
    { href: "/quick-inventory", icon: FileText, label: "Daily Logs", badge: null },
    { href: "/file-manager", icon: Folder, label: "File Manager & Contracts", badge: "Files" },
    { href: "/web-browser", icon: Globe, label: "Web Browser & Mails", badge: "Active" },
    { href: "/client-base", icon: Contact, label: "Client Base", badge: null },
    { href: "/team", icon: Users, label: "Team", badge: null },
    { href: "/settings", icon: Settings, label: "Settings", badge: null },
  ];

  const filteredLinks = allNavLinks.filter((link) =>
    link.label.toLowerCase().includes(searchFilter.toLowerCase().trim())
  );

  const handleLinkClick = (href: string) => {
    setIsOpen(false);
    if (onCloseBrowser) {
      onCloseBrowser();
    }
    router.push(href);
  };

  return (
    <>
      {/* 1. FLOATING PILL TRIGGER (ALWAYS VISIBLE & FLOATING OVER BROWSER VIEW) */}
      <div className="fixed bottom-6 left-6 z-[99999] flex items-center gap-2 select-none animate-in fade-in slide-in-from-bottom-4 duration-300">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "flex items-center gap-2.5 px-3.5 py-2.5 rounded-full shadow-2xl transition-all duration-200",
            "bg-zinc-950/95 hover:bg-zinc-900 text-white border-2 border-primary backdrop-blur-md",
            "ring-4 ring-black/40 hover:scale-105 active:scale-95 cursor-pointer"
          )}
          title="Click to open ieWorkFlow Sidebar Menu"
        >
          <div className="w-5 h-5 rounded-full overflow-hidden flex items-center justify-center bg-white/10 shrink-0">
            <IELogo className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold tracking-tight text-white flex items-center gap-1.5">
            ieWorkFlow Menu
            <Menu className="h-3.5 w-3.5 text-primary animate-pulse" />
          </span>
        </button>

        {/* Quick Return to Dashboard button directly on the floating dock */}
        {isBrowserActive && (
          <Button
            type="button"
            size="sm"
            onClick={() => handleLinkClick("/dashboard")}
            className="h-9 px-3 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-full shadow-2xl border border-primary/60 gap-1.5 hover:scale-105 active:scale-95 cursor-pointer ring-2 ring-black/40"
            title="Return directly to Dashboard"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Return to ieWorkFlow</span>
          </Button>
        )}
      </div>

      {/* 2. BACKDROP OVERLAY */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[99998] transition-opacity duration-200"
        />
      )}

      {/* 3. SLIDE-OUT FLOATING SIDEBAR DRAWER */}
      <aside
        className={cn(
          "fixed left-0 top-0 bottom-0 w-80 max-w-[85vw] bg-zinc-950 text-zinc-100 z-[99999] shadow-2xl border-r border-zinc-800 flex flex-col",
          "transition-transform duration-300 ease-out",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-white/10 flex items-center justify-center p-1 border border-primary/50 shadow-xs">
              <IELogo className="w-full h-full" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5">
                ieWorkFlow
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-primary/20 text-primary border-primary/40 font-semibold">
                  Sidebar
                </Badge>
              </h2>
              <p className="text-[11px] text-zinc-400">All Modules & Workspace</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="w-7 h-7 rounded-md hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
            title="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary Action: Big Return to Dashboard Button */}
        <div className="p-3 bg-zinc-900/40 border-b border-zinc-800 space-y-2">
          <Button
            type="button"
            onClick={() => handleLinkClick("/dashboard")}
            className="w-full h-9 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs gap-2 shadow-xs justify-start px-3"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>Return to Dashboard</span>
          </Button>

          {isBrowserActive && onCloseBrowser && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsOpen(false);
                onCloseBrowser();
              }}
              className="w-full h-8 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700 font-medium text-xs gap-2 justify-start px-3"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>Exit Browser (Close View)</span>
            </Button>
          )}
        </div>

        {/* Browser Quick Controls (if browser is active) */}
        {isBrowserActive && (
          <div className="px-3 py-2 bg-zinc-900/60 border-b border-zinc-800 space-y-1.5">
            <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider flex items-center justify-between">
              <span>Browser Controls</span>
              {currentUrl && (
                <span className="text-[10px] font-mono text-zinc-500 truncate max-w-[140px]" title={currentUrl}>
                  {currentUrl}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={onGoBack}
                disabled={!canGoBack}
                className="h-7 w-7 p-0 bg-zinc-800 border-zinc-700 text-zinc-200 shrink-0"
                title="Go Back"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={onGoForward}
                disabled={!canGoForward}
                className="h-7 w-7 p-0 bg-zinc-800 border-zinc-700 text-zinc-200 shrink-0"
                title="Go Forward"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={onReload}
                className="h-7 w-7 p-0 bg-zinc-800 border-zinc-700 text-zinc-200 shrink-0"
                title="Refresh Page"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsOpen(false);
                  if (onCloseBrowser) onCloseBrowser();
                  router.push("/web-browser");
                }}
                className="h-7 px-2 text-[11px] bg-zinc-800 border-zinc-700 text-zinc-200 flex-1 truncate"
                title="Browser Launchpad"
              >
                <Globe className="h-3 w-3 mr-1 text-primary shrink-0" />
                <span className="truncate">Browser Home</span>
              </Button>
            </div>
          </div>
        )}

        {/* Quick Search Filter */}
        <div className="p-2 border-b border-zinc-800">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <Input
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search modules..."
              className="h-8 pl-8 text-xs bg-zinc-900 border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus-visible:ring-primary/50"
            />
          </div>
        </div>

        {/* Navigation Items List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filteredLinks.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <button
                key={item.href}
                type="button"
                onClick={() => handleLinkClick(item.href)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium transition-colors text-left group",
                  isActive
                    ? "bg-primary/20 text-primary font-semibold border-l-2 border-primary"
                    : "text-zinc-300 hover:bg-zinc-800/80 hover:text-white"
                )}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? "text-primary" : "text-zinc-400 group-hover:text-zinc-200")} />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge ? (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-zinc-800 text-zinc-300 border-zinc-700">
                    {item.badge}
                  </Badge>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-zinc-800 bg-zinc-950 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Floating Menu Ready
          </span>
          <span className="text-zinc-500 text-[10px]">ieWorkFlow OS</span>
        </div>
      </aside>
    </>
  );
}
