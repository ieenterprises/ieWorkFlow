"use client";

import React, { useState, useRef } from "react";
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
  Home,
  ArrowLeft,
  RotateCcw,
  X,
  Maximize2,
  Lock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FloatingBrowserSidebar } from "@/components/floating-browser-sidebar";
import { IELogo } from "@/components/ie-logo";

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
  const [activeBrowseUrl, setActiveBrowseUrl] = useState<string | null>(null);
  const [browserInputUrl, setBrowserInputUrl] = useState("");
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Format input query to full URL
  const formatUrl = (input: string) => {
    const query = input.trim();
    if (!query) return "https://www.google.com";
    if (query.startsWith("http://") || query.startsWith("https://")) {
      return query;
    }
    if (query.includes(".") && !query.includes(" ")) {
      return "https://" + query;
    }
    return "https://www.google.com/search?q=" + encodeURIComponent(query);
  };

  // Launch browsing session in-app (with floating sidebar)
  const handleStartBrowsing = (targetUrl: string) => {
    const formatted = formatUrl(targetUrl);
    setActiveBrowseUrl(formatted);
    setBrowserInputUrl(formatted);
  };

  // Open webmail/service in an integrated standalone window (external popup)
  const handleOpenStandalone = (url: string, name: string) => {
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

  // Perform search / URL submit from hero bar
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    handleStartBrowsing(searchQuery);
    setSearchQuery("");
  };

  // Handle URL submit inside the active in-app browser top toolbar
  const handleBrowserNavSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!browserInputUrl.trim()) return;
    const formatted = formatUrl(browserInputUrl);
    setActiveBrowseUrl(formatted);
    setBrowserInputUrl(formatted);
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

  const handleReloadFrame = () => {
    if (iframeRef.current && activeBrowseUrl) {
      iframeRef.current.src = activeBrowseUrl;
    }
  };

  return (
    <div className="space-y-6">
      {/* =========================================================================
          ACTIVE FULLSCREEN IN-APP BROWSER VIEW (WITH FLOATING SIDEBAR OVERLAY)
         ========================================================================= */}
      {activeBrowseUrl && (
        <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-white animate-in fade-in duration-200">
          {/* Top Browser Chrome Toolbar */}
          <div className="h-14 bg-zinc-900 border-b border-zinc-800 px-3 flex items-center justify-between gap-3 shadow-md shrink-0">
            {/* Left: ieWorkFlow Exit Button & Logo */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => setActiveBrowseUrl(null)}
                className="h-9 px-3 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs gap-2 rounded-md shadow-xs"
                title="Exit browser and return to ieWorkFlow workspace"
              >
                <div className="w-4 h-4 rounded-full overflow-hidden flex items-center justify-center bg-white/20">
                  <IELogo className="w-4 h-4" />
                </div>
                <span>Return to ieWorkFlow</span>
              </Button>

              <div className="h-5 w-px bg-zinc-700 mx-1 hidden sm:block" />

              {/* Navigation controls */}
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => window.history.back()}
                  className="h-8 w-8 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800"
                  title="Back"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleReloadFrame}
                  className="h-8 w-8 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800"
                  title="Reload"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Center: URL Omnibox */}
            <form onSubmit={handleBrowserNavSubmit} className="flex-1 max-w-2xl mx-2">
              <div className="relative flex items-center">
                <Lock className="absolute left-3 h-3.5 w-3.5 text-zinc-500" />
                <Input
                  value={browserInputUrl}
                  onChange={(e) => setBrowserInputUrl(e.target.value)}
                  placeholder="Enter web address or search..."
                  className="h-9 pl-9 pr-14 text-xs bg-zinc-950 border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-md focus-visible:ring-primary"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="ghost"
                  className="absolute right-1 h-7 px-2 text-[11px] font-semibold text-primary hover:text-primary hover:bg-zinc-800"
                >
                  Go
                </Button>
              </div>
            </form>

            {/* Right: Quick shortcuts & window controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="hidden lg:flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleStartBrowsing("https://mail.google.com")}
                  className="h-8 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                >
                  Gmail
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleStartBrowsing("https://outlook.live.com/mail/")}
                  className="h-8 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                >
                  Outlook
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleStartBrowsing("https://mail.yahoo.com")}
                  className="h-8 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                >
                  Yahoo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleStartBrowsing("https://www.google.com")}
                  className="h-8 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                >
                  Google
                </Button>
              </div>

              <div className="h-5 w-px bg-zinc-700 mx-1 hidden lg:block" />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleOpenStandalone(activeBrowseUrl, "Workspace Window")}
                className="h-8 px-2.5 text-xs bg-zinc-800 border-zinc-700 text-zinc-200 hover:text-white hover:bg-zinc-700 gap-1.5 hidden sm:flex"
                title="Pop out into separate window"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Pop Out</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveBrowseUrl(null)}
                className="h-8 w-8 p-0 text-zinc-400 hover:text-white hover:bg-zinc-800"
                title="Close Browser View"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Sub-bar notice for blocked iframes / tips */}
          <div className="bg-zinc-900/90 border-b border-zinc-800 px-4 py-1.5 text-[11px] text-zinc-400 flex items-center justify-between flex-wrap gap-2">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Browsing in ieWorkFlow. Use the floating menu button at bottom-left to access all app pages anytime.</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-zinc-500">Notice: If an external site restricts iframe embedding:</span>
              <button
                type="button"
                onClick={() => handleOpenStandalone(activeBrowseUrl, "Standalone Window")}
                className="text-primary hover:underline font-medium"
              >
                Launch in Dedicated Window →
              </button>
            </div>
          </div>

          {/* Main Web Viewport */}
          <div className="flex-1 relative bg-white overflow-hidden">
            <iframe
              ref={iframeRef}
              src={activeBrowseUrl}
              className="w-full h-full border-0"
              title="ieWorkFlow Web Browser Viewport"
              allow="camera; microphone; geolocation; clipboard-read; clipboard-write; fullscreen"
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads"
            />
          </div>

          {/* FLOATING SIDEBAR OVERLAY (ALWAYS FLOATS DIRECTLY OVER THE BROWSER) */}
          <FloatingBrowserSidebar
            isBrowserActive={true}
            currentUrl={activeBrowseUrl}
            onCloseBrowser={() => setActiveBrowseUrl(null)}
            onReload={handleReloadFrame}
          />
        </div>
      )}

      {/* =========================================================================
          REGULAR PAGE LAUNCHPAD & HUB (WHEN NOT IN FULLSCREEN BROWSER MODE)
         ========================================================================= */}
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
                Browse in App
              </Button>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground pt-1">
              <span className="font-medium text-foreground">Quick Launch:</span>
              <button
                type="button"
                onClick={() => handleStartBrowsing("https://mail.google.com")}
                className="hover:text-primary transition-colors hover:underline font-medium"
              >
                ✉️ Gmail
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleStartBrowsing("https://outlook.live.com/mail/")}
                className="hover:text-primary transition-colors hover:underline font-medium"
              >
                📬 Outlook
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleStartBrowsing("https://mail.yahoo.com")}
                className="hover:text-primary transition-colors hover:underline font-medium"
              >
                🟣 Yahoo Mail
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleStartBrowsing("https://www.google.com")}
                className="hover:text-primary transition-colors hover:underline font-medium"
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

              <CardContent className="pt-0 space-y-2">
                <Button
                  onClick={() => handleStartBrowsing(srv.url)}
                  size="sm"
                  className="w-full text-xs font-semibold gap-1.5"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Browse in App</span>
                </Button>

                <Button
                  onClick={() => handleOpenStandalone(srv.url, srv.name)}
                  size="sm"
                  variant="outline"
                  className="w-full text-[11px] font-medium gap-1 text-muted-foreground hover:text-foreground"
                >
                  <span>Open Dedicated Window</span>
                  <ExternalLink className="h-3 w-3 ml-auto" />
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
                  <CheckCircle2 className="h-3.5 w-3.5" /> Floating Sidebar Menu Floating Over Browser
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

      {/* FLOATING SIDEBAR AVAILABLE ON LAUNCHPAD AS WELL */}
      <FloatingBrowserSidebar isBrowserActive={false} />
    </div>
  );
}
