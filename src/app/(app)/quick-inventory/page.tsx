"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { DailyLogsSection } from "./daily-logs-section";

export default function DailyLogsPage() {
  const { loggedInUser, users } = useSettings();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Logs"
        description="Log and track workshop waybills, material deliveries, job order notes, and daily operational records."
      />

      {/* Daily Logs Table & Workshop Daily Dump */}
      <DailyLogsSection loggedInUser={loggedInUser} users={users} />
    </div>
  );
}
