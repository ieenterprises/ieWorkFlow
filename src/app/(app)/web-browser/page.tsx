"use client";

import React, { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Globe,
  Mail,
  Search,
  ExternalLink,
  Laptop,
  CheckCircle2,
  Sparkles,
  Layers,
  ArrowRight,
  ShieldCheck,
  Copy,
  Check,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface WebService {
  id: string;
  name: string;
  category: "Email" | "Search" | "Tools";
  description: string;
  url: string;
  color: string;
  iconBg: string;
  badge: string;
}

const SERVICES: WebService[] = [
  {
    id: "gmail",
    name: "Google Mail (Gmail)",
    category: "Email",
    description: "Access your company Google Workspace or personal Gmail inbox, send and reply to emails seamlessly.",
    url: "https://mail.google.com",
    color: "text-rose-600 dark:text-rose-400",
    iconBg: "bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900",
    badge: "Google Workspace / Gmail",
  },
  {
    id: "outlook",
    name: "Microsoft Outlook",
    category: "Email",
    description: "Check your corporate Office 365, Microsoft Exchange, or Outlook.com emails and calendars in one click.",
    url: "https://outlook.live.com/mail/",
    color: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900",
    badge: "Microsoft 365 / Outlook",
  },
  {
    id: "yahoo",
    name: "Yahoo Mail",
    category: "Email",
    description: "Connect to your Yahoo Mail inbox, draft and manage communications without leaving your workspace.",
    url: "https://mail.yahoo.com",
    color: "text-purple-600 dark:text-purple-400",
    iconBg: "bg-purple-50 border-purple-200 dark:bg-purple-950/40 dark:border-purple-900",
    badge: "Yahoo Mail",
  },
  {
    id: "google",
    name: "Google Search",
    category: "Search",
    description: "Look up technical specifications, equipment manuals, vendor catalogs, standards, and web resources.",
    url: "https://www.google.com",
    color: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900",
    badge: "Web Search",
  },
];

export default function WebBrowserPage() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Open webmail/service in an integrated standalone window (frameless app mode)
  const handleOpenService = (url: string, name: string) => {
    const width = 1180;
    const height = 800;
    const left = Math.max(0, (window.screen.width - width) / 2);
    const top = Math.max(0, (window.screen.height - height) / 2);

    window.open(
      url,
      `_blank`,
      `width=${width},height=${height},top=${top},left=${left},toolbar=yes,location=yes,status=yes,menubar=no,scrollbars=yes,resizable=yes`
    );

    toast({
      title: `${name} Launched`,
      description: `Opening ${name} in a dedicated workspace window. You can interact with your emails while keeping ieWorkFlow open.`,
    });
  };

  // Perform instant Google search
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    let targetUrl = query;
    if (query.startsWith("http://") || query.startsWith("https://")) {
      targetUrl = query;
    } else if (query.includes(".") && !query.includes(" ")) {
      targetUrl = "https://" + query;
    } else {
      targetUrl = "https://www.google.com/search?q=" + encodeURIComponent(query);
    }

    window.open(targetUrl, "_blank", "noopener,noreferrer");
    setSearchQuery("");
  };

  const handleCopyCmd = () => {
    navigator.clipboard.writeText("npm run desktop");
    setCopiedCmd(true);
    toast({
      title: "Command Copied!",
      description: "Run 'npm run desktop' or double-click 'Launch-ieWorkFlow-Desktop.bat' to start the full desktop workstation.",
    });
    setTimeout(() => setCopiedCmd(false), 2500);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Web Browser & Workspace Mails"
        description="Unified internet browser and webmail workstation. Access Google, Gmail, Outlook, Yahoo Mail, and web portals without switching applications."
      />

      {/* Hero Search & Quick Address Bar */}
      <Card className="border-border shadow-xs bg-gradient-to-r from-primary/5 via-background to-primary/5">
        <CardContent className="p-6">
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Enter a web address (e.g. google.com, dhl.com) or search topic..."
                  className="pl-10 h-10 text-sm shadow-2xs"
                />
              </div>
              <Button type="submit" className="w-full sm:w-auto h-10 px-5 gap-2 font-semibold shrink-0">
                <Globe className="h-4 w-4" />
                Browse / Search
              </Button>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground pt-1">
              <span className="font-medium text-foreground">Quick Launch:</span>
              <button
                type="button"
                onClick={() => handleOpenService("https://mail.google.com", "Gmail")}
                className="hover:text-primary transition-colors hover:underline"
              >
                ✉️ Gmail
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleOpenService("https://outlook.live.com", "Outlook")}
                className="hover:text-primary transition-colors hover:underline"
              >
                📬 Outlook
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleOpenService("https://mail.yahoo.com", "Yahoo Mail")}
                className="hover:text-primary transition-colors hover:underline"
              >
                🟣 Yahoo Mail
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleOpenService("https://www.google.com", "Google")}
                className="hover:text-primary transition-colors hover:underline"
              >
                🔍 Google
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Featured Webmail & Communication Launchpad Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary" />
              Integrated Mail & Search Hub
            </h2>
            <p className="text-xs text-muted-foreground">
              Interact with your corporate or personal inboxes directly alongside your ieWorkFlow records.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SERVICES.map((srv) => (
            <Card
              key={srv.id}
              className="border-border hover:border-primary/50 transition-all hover:shadow-sm flex flex-col justify-between"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] font-semibold">
                    {srv.badge}
                  </Badge>
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${srv.iconBg}`}>
                    {srv.id === "google" ? (
                      <Search className={`h-4 w-4 ${srv.color}`} />
                    ) : (
                      <Mail className={`h-4 w-4 ${srv.color}`} />
                    )}
                  </div>
                </div>
                <CardTitle className="text-base font-bold mt-2">{srv.name}</CardTitle>
                <CardDescription className="text-xs line-clamp-2 mt-1">
                  {srv.description}
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-0">
                <Button
                  onClick={() => handleOpenService(srv.url, srv.name)}
                  size="sm"
                  className="w-full text-xs font-semibold gap-1.5"
                  variant="outline"
                >
                  <span>Open {srv.name.split(" ")[0]}</span>
                  <ExternalLink className="h-3.5 w-3.5 ml-auto" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Desktop Native Workstation Banner */}
      <Card className="border-primary/30 bg-primary/5 shadow-xs">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2">
                <Badge className="bg-primary text-primary-foreground font-semibold text-xs">
                  <Sparkles className="h-3 w-3 mr-1" /> Desktop Workstation App
                </Badge>
                <span className="text-xs font-medium text-muted-foreground">Option 2 (Packaged Desktop App)</span>
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Run ieWorkFlow with Native Browser Tabs
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The desktop edition provides a multi-tab Chromium workstation with full native tabs for Google, Gmail, Outlook, Yahoo Mail, and any internet website. Tabs maintain their logged-in sessions permanently and keep running in the background without losing state.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Full Tabbed Browsing
                </span>
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Persistent Google & Outlook Sign-In
                </span>
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Background Tab State Retention
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch md:items-center gap-2 shrink-0 w-full md:w-auto">
              <Button
                onClick={handleCopyCmd}
                variant="outline"
                size="sm"
                className="h-9 text-xs gap-1.5 font-mono bg-background"
                title="Copy launch command to clipboard"
              >
                {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>npm run desktop</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
