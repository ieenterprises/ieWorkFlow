"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AccountantWorkflowDesk } from "@/components/accountant-workflow-desk";

export default function AiAgentPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/accountant-workflow-desk");
  }, [router]);

  return <AccountantWorkflowDesk />;
}
