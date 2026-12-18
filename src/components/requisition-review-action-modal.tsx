"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, Send, UserCheck, XCircle } from "lucide-react";
import type { JobOrder, Request, User } from "@/lib/types";

export type ReviewModalActionMode =
  | "move_to_review"
  | "move_to_approval"
  | "authorize_to_workshop"
  | "return_to_review"
  | "cancel_request";

interface RequisitionReviewActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: Request | JobOrder | null;
  mode: ReviewModalActionMode;
  users: User[];
  loggedInUser: User | null;
  onConfirm: (payload: {
    mode: ReviewModalActionMode;
    selectedUserId?: string;
    note: string;
  }) => Promise<void>;
}

const MODE_COPY: Record<
  ReviewModalActionMode,
  {
    title: string;
    description: string;
    userLabel?: string;
    noteLabel: string;
    notePlaceholder: string;
    confirmLabel: string;
    requireUser: boolean;
    requireNote: boolean;
  }
> = {
  move_to_review: {
    title: "Move Request for Review",
    description:
      "Select the person who should review this request. It will appear in their Dashboard and move into the Review tab.",
    userLabel: "Select Reviewer *",
    noteLabel: "Review Instructions / Note (Optional)",
    notePlaceholder: "e.g. Please verify unit prices, vendor quote, and quantities before approval...",
    confirmLabel: "Send for Review",
    requireUser: true,
    requireNote: false,
  },
  move_to_approval: {
    title: "Complete Review & Move for Approval",
    description:
      "Select the Approver to send this reviewed request to. It will appear on the Approver's Dashboard and move to Pending Approval.",
    userLabel: "Select Final Approver *",
    noteLabel: "Reviewer Comment (Optional)",
    notePlaceholder: "e.g. Checked quote and stock balance; recommended for approval...",
    confirmLabel: "Move for Approval",
    requireUser: true,
    requireNote: false,
  },
  return_to_review: {
    title: "Send Back for Re-Review",
    description:
      "This request will not be approved yet. Select a Reviewer and explain what needs to be re-checked or corrected.",
    userLabel: "Assign Reviewer for Re-Review *",
    noteLabel: "Reason / Corrections Needed *",
    notePlaceholder: "e.g. Unit price looks high — please get a second vendor quote or verify scope...",
    confirmLabel: "Send Back to Review",
    requireUser: true,
    requireNote: true,
  },
  cancel_request: {
    title: "Cancel Request (Not Feasible)",
    description:
      "Cancel this request so it moves to Cancelled and is removed from active Review / Dashboard queues.",
    noteLabel: "Reason for Cancellation *",
    notePlaceholder: "e.g. Not feasible at this time / budget unavailable / duplicate request...",
    confirmLabel: "Confirm Cancel Request",
    requireUser: false,
    requireNote: true,
  },
  authorize_to_workshop: {
    title: "Move to Workshop — Select Authorizer",
    description:
      "Select who authorized moving this Job Order to the Workshop. The selected person will appear on Authorized.",
    userLabel: "Authorized By *",
    noteLabel: "Authorization Note (Optional)",
    notePlaceholder: "e.g. Authorized by Management / Ready for workshop execution...",
    confirmLabel: "Authorize & Move to Workshop",
    requireUser: true,
    requireNote: false,
  },
};

export function RequisitionReviewActionModal({
  isOpen,
  onClose,
  request,
  mode,
  users,
  loggedInUser,
  onConfirm,
}: RequisitionReviewActionModalProps) {
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const cfg = MODE_COPY[mode];

  useEffect(() => {
    if (!isOpen || !request) return;
    setNote("");
    if (mode === "return_to_review" && request.reviewedById) {
      setSelectedUserId(request.reviewedById);
    } else if (mode === "move_to_review" && request.assignedToIds?.[0]) {
      setSelectedUserId(request.assignedToIds[0]);
    } else if (mode === "authorize_to_workshop") {
      setSelectedUserId(request.approvedById || "");
    } else if (mode === "move_to_approval") {
      const defaultApprover =
        (request.approvedById && users.find((u) => u.id === request.approvedById)?.id) ||
        users.find(
          (u) =>
            u.id !== loggedInUser?.id &&
            (u.isSuperAdmin ||
              ["owner", "administrator", "admin", "manager"].includes((u.department || "").toLowerCase()))
        )?.id ||
        "";
      setSelectedUserId(defaultApprover);
    } else {
      setSelectedUserId("");
    }
  }, [isOpen, request, mode, users, loggedInUser?.id]);

  if (!request) return null;

  const isDisabled =
    isSubmitting ||
    (cfg.requireUser && !selectedUserId) ||
    (cfg.requireNote && !note.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDisabled) return;
    setIsSubmitting(true);
    try {
      await onConfirm({
        mode,
        selectedUserId: cfg.requireUser ? selectedUserId : undefined,
        note: note.trim(),
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
      <DialogContent className="sm:max-w-[480px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === "move_to_review" && <Send className="h-4 w-4 text-blue-600" />}
              {(mode === "move_to_approval" || mode === "authorize_to_workshop") && <UserCheck className="h-4 w-4 text-indigo-600" />}
              {mode === "return_to_review" && <RotateCcw className="h-4 w-4 text-amber-600" />}
              {mode === "cancel_request" && <XCircle className="h-4 w-4 text-destructive" />}
              <span>{cfg.title}</span>
            </DialogTitle>
            <DialogDescription>{cfg.description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="rounded-md border bg-muted/30 p-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-foreground">
                  {(request as any).purchaseOrderNumber || (request as any).jobOrderNumber || `REQ-${request.id.substring(0, 7).toUpperCase()}`}
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {request.status}
                </Badge>
              </div>
              {request.description && (
                <p className="text-muted-foreground line-clamp-2">{request.description}</p>
              )}
              {request.returnedForReviewReason && mode === "move_to_approval" && (
                <div className="mt-1.5 flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50 p-1.5 text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <span className="font-semibold">Previous Return Note:</span>{" "}
                    <span>{request.returnedForReviewReason}</span>
                  </div>
                </div>
              )}
            </div>

            {cfg.requireUser && cfg.userLabel && (
              <div className="space-y-1.5">
                <Label>{cfg.userLabel}</Label>
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a team member..." />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} {u.department ? `(${u.department})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>{cfg.noteLabel}</Label>
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={cfg.notePlaceholder}
                required={cfg.requireNote}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Back
            </Button>
            <Button
              type="submit"
              variant={mode === "cancel_request" ? "destructive" : "default"}
              disabled={isDisabled}
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : mode === "cancel_request" ? (
                <XCircle className="mr-2 h-4 w-4" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              {cfg.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
