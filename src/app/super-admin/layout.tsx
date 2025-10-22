import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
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
           <Button variant="outline" size="sm" className="absolute -bottom-20 left-0" asChild>
                <Link href="/">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Home
                </Link>
            </Button>
            {children}
        </div>
      </div>
    </SettingsProvider>
  );
}
