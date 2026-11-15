"use client";

import React, { useState, useEffect } from "react";
import { 
  KeyRound, 
  Copy, 
  Check, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  Terminal, 
  Cpu, 
  Globe, 
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

interface ApiIntegrationsCardProps {
  businessId: string;
}

export function ApiIntegrationsCard({ businessId }: ApiIntegrationsCardProps) {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);
  const [copiedTab, setCopiedTab] = useState<string | null>(null);

  // Fetch or create API key on load
  useEffect(() => {
    if (!businessId) return;
    let isMounted = true;

    async function loadKey() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/v1/api-key?businessId=${encodeURIComponent(businessId)}`);
        const data = await res.json();
        if (isMounted && data.success && data.apiKey) {
          setApiKey(data.apiKey);
        }
      } catch (err) {
        console.error("Failed to load API key:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadKey();
    return () => { isMounted = false; };
  }, [businessId]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    if (label === "key") {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedTab(label);
      setTimeout(() => setCopiedTab(null), 2000);
    }
    toast({
      title: "Copied to Clipboard!",
      description: `${label === "key" ? "API Key" : "Configuration code"} copied.`,
    });
  };

  const handleRotateKey = async () => {
    if (!confirm("Are you sure you want to rotate your API Key? Any external AI agents or scripts using the old key will need to be updated.")) {
      return;
    }
    setIsRotating(true);
    try {
      const res = await fetch("/api/v1/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId }),
      });
      const data = await res.json();
      if (data.success && data.apiKey) {
        setApiKey(data.apiKey);
        toast({
          title: "API Key Rotated",
          description: "New Single API Key has been generated and saved.",
        });
      } else {
        throw new Error(data.error || "Failed to rotate key");
      }
    } catch (err: any) {
      toast({
        title: "Key Rotation Failed",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsRotating(false);
    }
  };

  const maskedKey = apiKey ? `${apiKey.slice(0, 10)}••••••••••••••••••••••••••••••••` : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const mcpConfigCode = JSON.stringify(
    {
      mcpServers: {
        ieworkflow: {
          command: "node",
          args: ["scripts/ieworkflow-tool.mjs", "--mcp"],
          env: {
            IEWORKFLOW_API_URL: origin,
            IEWORKFLOW_API_KEY: apiKey || "YOUR_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  const curlHealthCode = `curl -H "x-api-key: ${apiKey || "YOUR_API_KEY"}" "${origin}/api/v1/health"`;
  const curlInventoryCode = `curl -H "x-api-key: ${apiKey || "YOUR_API_KEY"}" "${origin}/api/v1/inventory?outOfStock=true"`;
  const curlJobOrderCode = `curl -X POST "${origin}/api/v1/job-orders" \\
  -H "x-api-key: ${apiKey || "YOUR_API_KEY"}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "customerName": "Acme Industries",
    "type": "Order",
    "generalRemark": "Fabricate 5 Stainless Steel Flanges",
    "items": [{"description": "3-inch Flange", "quantity": 5, "price": 12000}]
  }'`;

  return (
    <Card className="border-border">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <KeyRound className="h-5 w-5 text-primary" />
              API & AI Agent Integrations
            </CardTitle>
            <CardDescription>
              Connect external AI agents (like Claude Desktop, Antigravity, or terminal CLI) to manage your inventory, requests, and jobs via secure REST API & MCP.
            </CardDescription>
          </div>
          <Badge variant="outline" className="w-fit text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 gap-1 text-xs">
            <ShieldCheck className="h-3.5 w-3.5" /> Single Key Authentication
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* API Key Box */}
        <div className="p-4 rounded-xl border bg-muted/30 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-semibold flex items-center gap-1.5">
              Live Secret API Key
            </Label>
            <span className="text-[11px] text-muted-foreground">Keep this key confidential. Do not share publicly.</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                readOnly
                value={isLoading ? "Generating API key..." : showKey ? apiKey : maskedKey}
                className="font-mono text-xs pr-10 bg-background"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                title={showKey ? "Hide key" : "Show key"}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 shrink-0"
              onClick={() => handleCopy(apiKey, "key")}
              disabled={isLoading || !apiKey}
            >
              {copiedKey ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              <span>{copiedKey ? "Copied" : "Copy Key"}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 shrink-0 hover:bg-destructive/10 hover:text-destructive"
              onClick={handleRotateKey}
              disabled={isLoading || isRotating}
              title="Generate a new key"
            >
              <RefreshCw className={`h-4 w-4 ${isRotating ? "animate-spin" : ""}`} />
              <span>Rotate</span>
            </Button>
          </div>
        </div>

        {/* Integration Instructions Tabs */}
        <Tabs defaultValue="mcp" className="space-y-4">
          <TabsList className="grid grid-cols-3 max-w-md">
            <TabsTrigger value="mcp" className="gap-1.5 text-xs">
              <Cpu className="h-3.5 w-3.5" /> MCP Server (AI)
            </TabsTrigger>
            <TabsTrigger value="curl" className="gap-1.5 text-xs">
              <Globe className="h-3.5 w-3.5" /> REST API (cURL)
            </TabsTrigger>
            <TabsTrigger value="cli" className="gap-1.5 text-xs">
              <Terminal className="h-3.5 w-3.5" /> Terminal CLI
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: MCP Server */}
          <TabsContent value="mcp" className="space-y-3">
            <div className="text-xs text-muted-foreground">
              Add this server configuration to your <strong>Claude Desktop</strong> (`claude_desktop_config.json`) or <strong>Antigravity MCP config</strong> to let AI agents autonomously query stock, create job orders, and manage requisitions.
            </div>
            <div className="relative rounded-lg border bg-zinc-950 p-3 text-zinc-100 font-mono text-[11px] overflow-x-auto">
              <pre>{mcpConfigCode}</pre>
              <Button
                size="sm"
                variant="ghost"
                className="absolute top-2 right-2 h-7 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                onClick={() => handleCopy(mcpConfigCode, "mcp")}
              >
                {copiedTab === "mcp" ? <Check className="h-3 w-3 text-emerald-400 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                {copiedTab === "mcp" ? "Copied" : "Copy"}
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: cURL REST API */}
          <TabsContent value="curl" className="space-y-3">
            <div className="text-xs text-muted-foreground">
              Send authenticated HTTP requests to your web application using the Single API Key in the <code>x-api-key</code> header:
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">1. Check API Status & Verified Business:</p>
              <div className="relative rounded-lg border bg-zinc-950 p-3 text-zinc-100 font-mono text-[11px] overflow-x-auto">
                <pre>{curlHealthCode}</pre>
                <Button
                  size="sm"
                  variant="ghost"
                  className="absolute top-2 right-2 h-7 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                  onClick={() => handleCopy(curlHealthCode, "curl1")}
                >
                  {copiedTab === "curl1" ? <Check className="h-3 w-3 text-emerald-400 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                  {copiedTab === "curl1" ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">2. Query Out of Stock Store Items:</p>
              <div className="relative rounded-lg border bg-zinc-950 p-3 text-zinc-100 font-mono text-[11px] overflow-x-auto">
                <pre>{curlInventoryCode}</pre>
                <Button
                  size="sm"
                  variant="ghost"
                  className="absolute top-2 right-2 h-7 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                  onClick={() => handleCopy(curlInventoryCode, "curl2")}
                >
                  {copiedTab === "curl2" ? <Check className="h-3 w-3 text-emerald-400 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                  {copiedTab === "curl2" ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">3. Create a Job Order via API:</p>
              <div className="relative rounded-lg border bg-zinc-950 p-3 text-zinc-100 font-mono text-[11px] overflow-x-auto">
                <pre>{curlJobOrderCode}</pre>
                <Button
                  size="sm"
                  variant="ghost"
                  className="absolute top-2 right-2 h-7 px-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
                  onClick={() => handleCopy(curlJobOrderCode, "curl3")}
                >
                  {copiedTab === "curl3" ? <Check className="h-3 w-3 text-emerald-400 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                  {copiedTab === "curl3" ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* TAB 3: CLI Usage */}
          <TabsContent value="cli" className="space-y-3">
            <div className="text-xs text-muted-foreground">
              Run terminal commands from your project root:
            </div>
            <div className="rounded-lg border bg-zinc-950 p-3 text-zinc-100 font-mono text-[11px] space-y-2">
              <p className="text-emerald-400"># Set your API Key in your shell or .env:</p>
              <p className="text-zinc-400">export IEWORKFLOW_API_KEY="{apiKey || "YOUR_KEY"}"</p>
              <p className="text-emerald-400 pt-2"># List inventory items:</p>
              <p>npm run cli -- inventory list --out-of-stock</p>
              <p className="text-emerald-400 pt-2"># List pending purchase orders & requisitions:</p>
              <p>npm run cli -- requests list --status Pending</p>
              <p className="text-emerald-400 pt-2"># Create a Job Order from terminal:</p>
              <p>npm run cli -- jobs create --customer "Shell" --desc "Valves repair"</p>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
