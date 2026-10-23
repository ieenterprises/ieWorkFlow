"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Briefcase, FileText, Wrench, Menu } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

export function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const pathname = usePathname();

  const navItems = [
    {
      href: "/dashboard",
      label: "Home",
      icon: LayoutDashboard,
      active: pathname === "/dashboard",
    },
    {
      href: "/job-orders",
      label: "Jobs",
      icon: Briefcase,
      active: pathname.startsWith("/job-orders"),
    },
    {
      href: "/requests",
      label: "Requests",
      icon: FileText,
      active: pathname.startsWith("/requests") || pathname.startsWith("/requisitions"),
    },
    {
      href: "/workshop",
      label: "WorkFlow",
      icon: Wrench,
      active: pathname.startsWith("/workshop") || pathname.startsWith("/accountant-workflow"),
    },
  ];

  return (
    <nav 
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-md border-t border-border shadow-[0_-2px_10px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-center justify-around h-14 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center flex-1 h-full min-w-0 px-1 py-1 text-xs font-medium transition-colors",
                item.active
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className={cn("h-5 w-5 mb-0.5", item.active && "stroke-[2.5px]")} />
              <span className="truncate text-[10px] sm:text-xs leading-none">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center flex-1 h-full min-w-0 px-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <Menu className="h-5 w-5 mb-0.5" />
          <span className="truncate text-[10px] sm:text-xs leading-none">More</span>
        </button>
      </div>
    </nav>
  );
}
