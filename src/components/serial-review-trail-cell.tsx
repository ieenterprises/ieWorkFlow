"use client";

import React from "react";
import { Check, Clock, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Request, User } from "@/lib/types";
import { buildSerialReviewTrail, type SerialReviewStep } from "@/lib/request-signatory-actions";

interface SerialReviewTrailCellProps {
  steps?: SerialReviewStep[];
  request?: Partial<Request>;
  users?: User[];
}

/**
 * Renders the sequential "Reviewed By" trail top-to-bottom (1st reviewer at top,
 * subsequent reviewers next, and current pending/in-review assignee at the bottom).
 */
export function SerialReviewTrailCell({ steps, request, users = [] }: SerialReviewTrailCellProps) {
  const trail = steps ?? buildSerialReviewTrail(request, users);

  if (!trail || trail.length === 0) {
    return <span className="text-muted-foreground text-xs italic">—</span>;
  }

  return (
    <div className="flex flex-col gap-1 min-w-[165px]">
      {trail.map((step, idx) => {
        const firstName = step.name.trim().split(/\s+/)[0] || step.name;
        return (
          <div
            key={`${idx}-${step.name}-${step.status}`}
            className="flex items-center gap-1.5 text-xs"
            title={`${idx + 1}. ${step.name} (${step.statusLabel})${step.note ? `: "${step.note}"` : ""}`}
          >
            <span className="text-[10px] font-mono text-muted-foreground w-4 shrink-0">
              {idx + 1}.
            </span>
            <Badge
              variant="outline"
              className={cn(
                "text-[11px] font-normal py-0 px-1.5 h-5 gap-1",
                step.status === "reviewed" &&
                  "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300",
                step.status === "returned" &&
                  "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300",
                step.status === "pending" &&
                  "bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/40 dark:text-sky-300 font-medium"
              )}
            >
              {step.status === "reviewed" && <Check className="h-3 w-3 shrink-0" />}
              {step.status === "returned" && <RotateCcw className="h-3 w-3 shrink-0" />}
              {step.status === "pending" && <Clock className="h-3 w-3 shrink-0" />}
              <span>{firstName}</span>
            </Badge>
            <span
              className={cn(
                "text-[10px] whitespace-nowrap",
                step.status === "reviewed" && "text-emerald-700 dark:text-emerald-400",
                step.status === "returned" && "text-amber-700 dark:text-amber-400",
                step.status === "pending" && "text-sky-700 dark:text-sky-400 font-medium"
              )}
            >
              {step.statusLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
