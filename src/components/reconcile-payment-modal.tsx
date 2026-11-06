"use client";

import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CalendarCheck,
  Calendar,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle,
  Loader2,
  Info,
} from "lucide-react";
import { Request, Payment, PaymentStatus } from "@/lib/types";
import { updateDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";
import { sanitizeFirestoreData } from "@/lib/utils";

interface ReconcilePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  requisition: Request | null;
  currency?: string;
  onUpdated?: (updatedReq: Request) => void;
  paymentTypes?: { id: string; name: string }[];
}

export function ReconcilePaymentModal({
  isOpen,
  onClose,
  requisition,
  currency = "NGN",
  onUpdated,
  paymentTypes = [
    { id: "cash", name: "Cash" },
    { id: "transfer", name: "Bank Transfer" },
    { id: "cheque", name: "Cheque" },
    { id: "pos", name: "POS / Card" },
  ],
}: ReconcilePaymentModalProps) {
  const { toast } = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!requisition) {
      setPayments([]);
      return;
    }

    const defaultDate = requisition.date || new Date().toISOString();
    const existing = requisition.payments || [];

    if (existing.length === 0 && requisition.paymentStatus === "Fully Paid") {
      // Create default payment with requisition date and total cost
      setPayments([
        {
          id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          date: defaultDate,
          amount: Number(requisition.totalCost) || 0,
          method: paymentTypes[0]?.name || "Cash",
        },
      ]);
    } else {
      setPayments(
        existing.map((p) => ({
          ...p,
          date: p.date || defaultDate,
        }))
      );
    }
  }, [requisition, isOpen, paymentTypes]);

  if (!requisition) return null;

  const totalCost = Number(requisition.totalCost) || 0;
  const totalPaid = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const balanceDue = Math.max(0, totalCost - totalPaid);

  const reqFormattedDate = requisition.date
    ? (() => {
        try {
          return format(new Date(requisition.date), "MMM d, yyyy");
        } catch {
          return "N/A";
        }
      })()
    : "N/A";

  const reqIsoDate = requisition.date
    ? (() => {
        try {
          return format(new Date(requisition.date), "yyyy-MM-dd");
        } catch {
          return "";
        }
      })()
    : "";

  const handleSyncAllToReqDate = () => {
    if (!requisition.date) return;
    setPayments((prev) =>
      prev.map((p) => ({
        ...p,
        date: requisition.date,
      }))
    );
    toast({
      title: "Payment Dates Reconciled",
      description: `All payment dates set to match request date (${reqFormattedDate}).`,
    });
  };

  const handlePaymentDateChange = (id: string, dateStr: string) => {
    if (!dateStr) return;
    const [y, m, d] = dateStr.split("-").map(Number);
    setPayments((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const current = p.date ? new Date(p.date) : new Date();
        current.setFullYear(y, m - 1, d);
        return { ...p, date: current.toISOString() };
      })
    );
  };

  const handlePaymentFieldChange = (
    id: string,
    field: "amount" | "method",
    val: any
  ) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: val } : p))
    );
  };

  const handleAddPayment = () => {
    const newPay: Payment = {
      id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      date: requisition.date || new Date().toISOString(),
      amount: balanceDue > 0 ? balanceDue : 0,
      method: paymentTypes[0]?.name || "Cash",
    };
    setPayments((prev) => [...prev, newPay]);
  };

  const handleRemovePayment = (id: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const newTotalPaid = payments.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      );

      let derivedStatus: PaymentStatus = requisition.paymentStatus || "Unpaid";
      if (totalCost > 0 && newTotalPaid >= totalCost) {
        derivedStatus = "Fully Paid";
      } else if (newTotalPaid > 0) {
        derivedStatus = "Partially Paid";
      } else if (payments.length > 0) {
        derivedStatus = "Partially Paid";
      } else {
        derivedStatus = "Unpaid";
      }

      const updatePayload = sanitizeFirestoreData({
        payments,
        paymentStatus: derivedStatus,
        updatedAt: new Date().toISOString(),
      });

      await updateDoc(doc(db, "requests", requisition.id), updatePayload);

      const updatedReq: Request = {
        ...requisition,
        payments,
        paymentStatus: derivedStatus,
      };

      if (onUpdated) {
        onUpdated(updatedReq);
      }

      toast({
        title: "Payment Dates Reconciled",
        description: `Payment records for PO #${requisition.purchaseOrderNumber || requisition.id.slice(0, 6)} updated successfully.`,
      });

      onClose();
    } catch (error: any) {
      console.error("Error updating payment date:", error);
      toast({
        title: "Failed to Update Payment Date",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-full bg-emerald-100 text-emerald-700">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg">
                Reconcile & Update Payment Date
              </DialogTitle>
              <DialogDescription>
                Ensure payment record dates reconcile with the request date.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Request Overview Card */}
        <div className="p-3.5 bg-muted/40 border rounded-lg space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <div className="font-semibold text-foreground">
              PO #{requisition.purchaseOrderNumber || requisition.id.slice(0, 6)}
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              <span>Request Date:</span>
              <span className="font-bold text-foreground">
                {reqFormattedDate}
              </span>
            </div>
          </div>

          <div className="text-xs text-muted-foreground truncate">
            <span className="font-medium text-foreground">Description: </span>
            {requisition.description || "No description"}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t text-xs">
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Total Cost:
              </span>
              <span className="font-mono font-bold">
                {currency}
                {totalCost.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Total Paid:
              </span>
              <span className="font-mono font-bold text-emerald-600">
                {currency}
                {totalPaid.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Balance Due:
              </span>
              <span
                className={`font-mono font-bold ${
                  balanceDue > 0 ? "text-amber-600" : "text-emerald-700"
                }`}
              >
                {currency}
                {balanceDue.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Sync Action Banner */}
        <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
          <div className="flex items-center gap-2 text-emerald-900">
            <Info className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              Click to reconcile all payment dates to{" "}
              <strong>{reqFormattedDate}</strong>
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={handleSyncAllToReqDate}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
          >
            <RotateCcw className="h-3 w-3" />
            Sync to Request Date
          </Button>
        </div>

        {/* Payments List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">
              Payment Dates & Records ({payments.length})
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddPayment}
              className="h-7 text-xs gap-1"
            >
              <Plus className="h-3 w-3" />
              Add Payment
            </Button>
          </div>

          <div className="space-y-2 max-h-[36vh] overflow-y-auto pr-1">
            {payments.length === 0 ? (
              <div className="text-center py-6 text-xs text-muted-foreground border rounded-lg border-dashed">
                No payment records attached. Click "Add Payment" or set payment
                status to record a payment with the request date.
              </div>
            ) : (
              payments.map((p, idx) => {
                const payDateStr = p.date
                  ? (() => {
                      try {
                        return format(new Date(p.date), "yyyy-MM-dd");
                      } catch {
                        return "";
                      }
                    })()
                  : "";

                const isReconciled =
                  reqIsoDate && payDateStr && reqIsoDate === payDateStr;

                return (
                  <div
                    key={p.id || idx}
                    className="p-2.5 rounded-lg border bg-card space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-muted-foreground">
                          Payment #{idx + 1}
                        </span>
                        {isReconciled ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 gap-1 h-5 px-1.5"
                          >
                            <CheckCircle className="h-2.5 w-2.5" /> Reconciled
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-amber-50 text-amber-700 border-amber-300 h-5 px-1.5"
                          >
                            Date Mismatch
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {!isReconciled && requisition.date && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 text-[11px] px-2 text-emerald-700 hover:bg-emerald-100"
                            onClick={() =>
                              handlePaymentDateChange(p.id, reqIsoDate)
                            }
                            title="Match Request Date"
                          >
                            Match Request Date
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-destructive hover:bg-destructive/10"
                          onClick={() => handleRemovePayment(p.id)}
                          title="Remove Payment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Payment Date
                        </Label>
                        <Input
                          type="date"
                          value={payDateStr}
                          onChange={(e) =>
                            handlePaymentDateChange(p.id, e.target.value)
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Amount ({currency})
                        </Label>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Amount"
                          value={p.amount}
                          onChange={(e) =>
                            handlePaymentFieldChange(
                              p.id,
                              "amount",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Method
                        </Label>
                        <Select
                          value={p.method}
                          onValueChange={(val) =>
                            handlePaymentFieldChange(p.id, "method", val)
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Method" />
                          </SelectTrigger>
                          <SelectContent>
                            {paymentTypes.map((pt) => (
                              <SelectItem
                                key={pt.id}
                                value={pt.name}
                                className="text-xs"
                              >
                                {pt.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle className="h-4 w-4" />
            )}
            Save & Reconcile
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
