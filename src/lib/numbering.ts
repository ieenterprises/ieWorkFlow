import { format } from "date-fns";
import { JobOrder, Request } from "@/lib/types";

/**
 * Extracts clean, concise initials from a name.
 * - Multi-word (e.g., "John Doe", "Dangote Cement", "Total Energies"): first letter of each word (e.g. "JD", "DC", "TE").
 * - Single word / acronym (e.g., "NNPC", "IE", "Shell"): short acronym or first 2-3 letters (e.g. "NNPC", "IE", "SHE").
 * - Empty / null: returns specified fallback (e.g., "IE" for business, "CUST" for client).
 */
export function extractInitials(name?: string | null, fallback = "IE", maxChars = 4): string {
  if (!name || !name.trim()) return fallback;
  const cleaned = name.trim().replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words.map((w) => w[0]).join("").toUpperCase().substring(0, maxChars);
  }
  if (words.length === 1) {
    const single = words[0].toUpperCase();
    if (single.length <= maxChars) return single;
    return single.substring(0, Math.min(3, maxChars));
  }
  return fallback;
}

/**
 * Generates standard Job Order number:
 * Format: [Initial of Business]-[Initials of Customer/client]-[month]-[year]-[serial number]
 * e.g. IE-JD-10-26-001
 */
export function generateJobOrderNumber(options: {
  businessName?: string | null;
  customerName?: string | null;
  customerCode?: string | null;
  date?: string | Date | null;
  existingJobOrders?: JobOrder[];
} = {}): string {
  const targetDate = options?.date ? new Date(options.date) : new Date();
  const validDate = isNaN(targetDate.getTime()) ? new Date() : targetDate;
  const mm = format(validDate, "MM");
  const yy = format(validDate, "yy");

  const businessInitials = extractInitials(options?.businessName, "IE", 3);
  const customerInitials = options?.customerCode && options.customerCode.trim()
    ? options.customerCode.trim().toUpperCase()
    : extractInitials(options?.customerName, "CUST", 4);

  const allSerials = (options?.existingJobOrders || [])
    .map((jo) => {
      if (!jo?.jobOrderNumber) return 0;
      const parts = jo.jobOrderNumber.split("-");
      const lastPart = parts[parts.length - 1];
      const num = parseInt(lastPart, 10);
      return isNaN(num) ? 0 : num;
    })
    .filter((n) => n > 0);

  const maxNumber = allSerials.length > 0 ? Math.max(...allSerials) : 0;
  const sn = (maxNumber + 1).toString().padStart(3, "0");

  return `${businessInitials}-${customerInitials}-${mm}-${yy}-${sn}`;
}

/**
 * Generates standard Purchase Order (PO) number:
 * Format: PO-[year]-[serial number]
 * e.g. PO-2026-001
 */
export function generatePurchaseOrderNumber(options: {
  date?: string | Date | null;
  existingRequests?: Request[];
} = {}): string {
  const targetDate = options?.date ? new Date(options.date) : new Date();
  const validDate = isNaN(targetDate.getTime()) ? new Date() : targetDate;
  const year = validDate.getFullYear();
  const yearPrefix = `PO-${year}-`;
  const yearShortPrefix = `PO-${format(validDate, "yy")}-`;

  const existingNumbers = (options?.existingRequests || [])
    .map((req) => req?.purchaseOrderNumber)
    .filter(
      (num): num is string =>
        typeof num === "string" && (num.startsWith(yearPrefix) || num.startsWith(yearShortPrefix))
    )
    .map((num) => {
      const parts = num.split("-");
      const lastPart = parts[parts.length - 1];
      const n = parseInt(lastPart, 10);
      return isNaN(n) ? 0 : n;
    })
    .filter((n) => n > 0);

  const maxNumber = existingNumbers.length > 0 ? Math.max(...existingNumbers) : 0;
  const nextNumber = maxNumber + 1;
  const sn = nextNumber.toString().padStart(3, "0");

  return `${yearPrefix}${sn}`;
}
