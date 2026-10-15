"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function IssuanceRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/stockmovement");
  }, [router]);

  return (
    <div className="flex h-[50vh] flex-col items-center justify-center space-y-4 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <p className="text-sm text-muted-foreground">Redirecting to Stock Movement...</p>
    </div>
  );
}
