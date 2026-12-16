"use client";

import React from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileSignature } from "lucide-react";
import type { User } from "@/lib/types";

export interface RequestDocumentSignatoriesCardProps {
  users: User[];
  loggedInUser?: User | null;
  isRequestMode: boolean;

  // 1. Initiator (Header Initiator + Email)
  initiatorName: string;
  initiatorEmail: string;
  onInitiatorChange: (name: string, email: string) => void;

  // 2. Requested By
  requesterSignatory: string;
  requesterSignerName: string;
  onRequesterSignatoryChange: (name: string, title: string) => void;
  onRequesterSignerChange: (name: string, signatureUrl: string) => void;

  // 3. Reviewed By
  reviewerSignatory: string;
  reviewerSignerName: string;
  onReviewerSignatoryChange: (name: string, title: string, matchedUser?: User | null) => void;
  onReviewerSignerChange: (name: string, signatureUrl: string) => void;

  // 4. Approved By
  authorizerSignatory: string;
  authorizerSignerName: string;
  onAuthorizerSignatoryChange: (name: string, title: string, matchedUser?: User | null) => void;
  onAuthorizerSignerChange: (name: string, signatureUrl: string) => void;

  // 5. Received By
  receivedBySignatory: string;
  receivedBySignerName: string;
  onReceivedBySignatoryChange: (name: string, title: string, matchedUser?: User | null) => void;
  onReceivedBySignerChange: (name: string, signatureUrl: string) => void;

  canTriggerWorkflowActions?: boolean;
}

export function RequestDocumentSignatoriesCard({
  users,
  loggedInUser,
  isRequestMode,
  initiatorName,
  initiatorEmail,
  onInitiatorChange,
  requesterSignatory,
  requesterSignerName,
  onRequesterSignatoryChange,
  onRequesterSignerChange,
  reviewerSignatory,
  reviewerSignerName,
  onReviewerSignatoryChange,
  onReviewerSignerChange,
  authorizerSignatory,
  authorizerSignerName,
  onAuthorizerSignatoryChange,
  onAuthorizerSignerChange,
  receivedBySignatory,
  receivedBySignerName,
  onReceivedBySignatoryChange,
  onReceivedBySignerChange,
  canTriggerWorkflowActions = false,
}: RequestDocumentSignatoriesCardProps) {
  const effectiveInitiatorName = initiatorName || loggedInUser?.name || "";
  const effectiveInitiatorUser = users.find(
    (u) => u.name === effectiveInitiatorName || u.id === effectiveInitiatorName
  );
  const effectiveInitiatorEmail =
    initiatorEmail ||
    effectiveInitiatorUser?.email ||
    (effectiveInitiatorName === loggedInUser?.name ? loggedInUser?.email || "" : "");

  return (
    <div className="p-3 bg-slate-50/70 dark:bg-slate-900/40 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-blue-600" />
          <span className="font-semibold text-xs text-foreground">Document Signatories:</span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {canTriggerWorkflowActions
            ? 'Select signers or use "Sign For" • Updating Reviewed By / Approved By / Received By performs workflow actions'
            : 'Select signers or use "Sign For"'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
        {/* 1. Initiator (Before Requested By) */}
        <div className="p-2.5 rounded border bg-background space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              1. Initiator:
            </Label>
            {loggedInUser?.name && initiatorName && initiatorName !== loggedInUser.name && (
              <button
                type="button"
                onClick={() => onInitiatorChange(loggedInUser.name, loggedInUser.email || "")}
                className="text-[10px] text-indigo-600 hover:underline"
              >
                Reset to Me
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Initiator (Name at header):</Label>
            <Select
              value={effectiveInitiatorName || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onInitiatorChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  onInitiatorChange(u ? u.name : val, u?.email || "");
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Initiator..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.portfolio ? `(${u.portfolio})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {effectiveInitiatorName && (
            <div className="pt-0.5 space-y-0.5">
              {effectiveInitiatorUser?.portfolio && (
                <span className="text-[10px] text-slate-600 dark:text-slate-400 font-medium block truncate">
                  {effectiveInitiatorUser.portfolio}
                </span>
              )}
              {effectiveInitiatorEmail && (
                <span className="text-[10px] text-muted-foreground block truncate">
                  {effectiveInitiatorEmail}
                </span>
              )}
            </div>
          )}
        </div>

        {/* 2. Requested By */}
        <div className="p-2.5 rounded border bg-background space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              2. Requested By:
            </Label>
            {requesterSignatory && (
              <button
                type="button"
                onClick={() => {
                  onRequesterSignatoryChange("", "");
                  onRequesterSignerChange("", "");
                }}
                className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
            <Select
              value={requesterSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onRequesterSignatoryChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  const name = u ? u.name : val;
                  onRequesterSignatoryChange(name, u?.portfolio || u?.department || "Requester");
                  if (!requesterSignerName) {
                    onRequesterSignerChange(name, u?.signatureUrl || "");
                  }
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Requester..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.portfolio ? `(${u.portfolio})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
              {requesterSignerName && requesterSignatory && requesterSignerName !== requesterSignatory && (
                <button
                  type="button"
                  onClick={() => {
                    const u = users.find((x) => x.name === requesterSignatory);
                    onRequesterSignerChange(requesterSignatory, u?.signatureUrl || "");
                  }}
                  className="text-[10px] text-indigo-600 hover:underline"
                >
                  Same as Req
                </button>
              )}
            </div>
            <Select
              value={requesterSignerName || requesterSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onRequesterSignerChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  onRequesterSignerChange(u ? u.name : val, u?.signatureUrl || "");
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Signer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank Signature) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.signatureUrl ? "✓ (Signature on file)" : "(No signature)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {requesterSignerName && (
            <div className="pt-0.5">
              {requesterSignatory &&
              requesterSignerName.trim().toLowerCase() !== requesterSignatory.trim().toLowerCase() ? (
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                  Signing <span className="underline">For:</span> {requesterSignatory}
                </span>
              ) : (
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                  Signing for themself
                </span>
              )}
            </div>
          )}
        </div>

        {/* 3. Reviewed By (Triggers Review Action -> For Review) */}
        <div className="p-2.5 rounded border bg-background space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              3. Reviewed By:
            </Label>
            {reviewerSignatory && (
              <button
                type="button"
                onClick={() => {
                  onReviewerSignatoryChange("", "", null);
                  onReviewerSignerChange("", "");
                }}
                className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
            <Select
              value={reviewerSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onReviewerSignatoryChange("", "", null);
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  const name = u ? u.name : val;
                  onReviewerSignatoryChange(
                    name,
                    u?.portfolio || u?.department || "Reviewer",
                    u || null
                  );
                  if (!reviewerSignerName) {
                    onReviewerSignerChange(name, u?.signatureUrl || "");
                  }
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Reviewer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.portfolio ? `(${u.portfolio})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
              {reviewerSignerName && reviewerSignatory && reviewerSignerName !== reviewerSignatory && (
                <button
                  type="button"
                  onClick={() => {
                    const u = users.find((x) => x.name === reviewerSignatory);
                    onReviewerSignerChange(reviewerSignatory, u?.signatureUrl || "");
                  }}
                  className="text-[10px] text-indigo-600 hover:underline"
                >
                  Same as Rev
                </button>
              )}
            </div>
            <Select
              value={reviewerSignerName || reviewerSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onReviewerSignerChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  onReviewerSignerChange(u ? u.name : val, u?.signatureUrl || "");
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Signer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank Signature) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.signatureUrl ? "✓ (Signature on file)" : "(No signature)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {reviewerSignerName && (
            <div className="pt-0.5">
              {reviewerSignatory &&
              reviewerSignerName.trim().toLowerCase() !== reviewerSignatory.trim().toLowerCase() ? (
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                  Signing <span className="underline">For:</span> {reviewerSignatory}
                </span>
              ) : (
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                  Signing for themself
                </span>
              )}
            </div>
          )}
        </div>

        {/* 4. Approved By (Triggers Approval Action) */}
        <div className="p-2.5 rounded border bg-background space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              4. Approved By:
            </Label>
            {authorizerSignatory && (
              <button
                type="button"
                onClick={() => {
                  onAuthorizerSignatoryChange("", "", null);
                  onAuthorizerSignerChange("", "");
                }}
                className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
            <Select
              value={authorizerSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onAuthorizerSignatoryChange("", "", null);
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  const name = u ? u.name : val;
                  onAuthorizerSignatoryChange(
                    name,
                    u?.portfolio || u?.department || "Authorizer / Approver",
                    u || null
                  );
                  if (!authorizerSignerName) {
                    onAuthorizerSignerChange(name, u?.signatureUrl || "");
                  }
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Authorizer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.portfolio ? `(${u.portfolio})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
              {authorizerSignerName && authorizerSignatory && authorizerSignerName !== authorizerSignatory && (
                <button
                  type="button"
                  onClick={() => {
                    const u = users.find((x) => x.name === authorizerSignatory);
                    onAuthorizerSignerChange(authorizerSignatory, u?.signatureUrl || "");
                  }}
                  className="text-[10px] text-indigo-600 hover:underline"
                >
                  Same as Auth
                </button>
              )}
            </div>
            <Select
              value={authorizerSignerName || authorizerSignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onAuthorizerSignerChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  onAuthorizerSignerChange(u ? u.name : val, u?.signatureUrl || "");
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Signer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank Signature) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.signatureUrl ? "✓ (Signature on file)" : "(No signature)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {authorizerSignerName && (
            <div className="pt-0.5">
              {authorizerSignatory &&
              authorizerSignerName.trim().toLowerCase() !== authorizerSignatory.trim().toLowerCase() ? (
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                  Signing <span className="underline">For:</span> {authorizerSignatory}
                </span>
              ) : (
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                  Signing for themself
                </span>
              )}
            </div>
          )}
        </div>

        {/* 5. Received By (Triggers Receipt / Issuance Action) */}
        <div
          className={`p-2.5 rounded border bg-background space-y-2 ${
            isRequestMode ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
              5. Received By:{" "}
              {isRequestMode && (
                <span className="text-[10px] font-normal text-muted-foreground">(Hidden in Request Mode)</span>
              )}
            </Label>
            {!isRequestMode && receivedBySignatory && (
              <button
                type="button"
                onClick={() => {
                  onReceivedBySignatoryChange("", "", null);
                  onReceivedBySignerChange("", "");
                }}
                className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
            <Select
              disabled={isRequestMode}
              value={receivedBySignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onReceivedBySignatoryChange("", "", null);
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  const name = u ? u.name : val;
                  onReceivedBySignatoryChange(
                    name,
                    u?.portfolio || u?.department || "Received By",
                    u || null
                  );
                  if (!receivedBySignerName) {
                    onReceivedBySignerChange(name, u?.signatureUrl || "");
                  }
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Receiver..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.portfolio ? `(${u.portfolio})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
              {receivedBySignerName && receivedBySignatory && receivedBySignerName !== receivedBySignatory && (
                <button
                  type="button"
                  onClick={() => {
                    const u = users.find((x) => x.name === receivedBySignatory);
                    onReceivedBySignerChange(receivedBySignatory, u?.signatureUrl || "");
                  }}
                  className="text-[10px] text-indigo-600 hover:underline"
                >
                  Same as Rec
                </button>
              )}
            </div>
            <Select
              disabled={isRequestMode}
              value={receivedBySignerName || receivedBySignatory || "NONE"}
              onValueChange={(val) => {
                if (val === "NONE") {
                  onReceivedBySignerChange("", "");
                } else {
                  const u = users.find((x) => x.name === val || x.id === val);
                  onReceivedBySignerChange(u ? u.name : val, u?.signatureUrl || "");
                }
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-background">
                <SelectValue placeholder="Select Signer..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                  — None (Blank Signature) —
                </SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.name} className="text-xs">
                    {u.name} {u.signatureUrl ? "✓ (Signature on file)" : "(No signature)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {!isRequestMode && receivedBySignerName && (
            <div className="pt-0.5">
              {receivedBySignatory &&
              receivedBySignerName.trim().toLowerCase() !== receivedBySignatory.trim().toLowerCase() ? (
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                  Signing <span className="underline">For:</span> {receivedBySignatory}
                </span>
              ) : (
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                  Signing for themself
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
