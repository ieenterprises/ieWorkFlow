import jsPDF from "jspdf";
import type { JobOrder, Business } from "./types";

export interface GeneratedPdfResult {
  filename: string;
  blob: Blob;
  dataUri: string;
}

/**
 * Formats numbers into currency string with 2 decimal places.
 */
function formatCurrency(amount: number, currency: string = "$"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currency} ${formatted}`;
}

/**
 * Generates an official, publication-quality A4 PDF for a Job Order (Invoice or Quote).
 */
export function generateJobOrderPdf(
  jobOrder: JobOrder,
  documentType: "Invoice" | "Quote" | "Waybill" | "Full Report" = "Invoice",
  currency: string = "$",
  businessProfile?: Business | null
): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Colors
  const primaryColor: [number, number, number] = [30, 41, 59]; // slate-800
  const accentColor: [number, number, number] =
    documentType === "Invoice"
      ? [16, 185, 129] // emerald-500
      : documentType === "Quote"
      ? [59, 130, 246] // blue-500
      : [99, 102, 241]; // indigo-500

  const mutedText: [number, number, number] = [100, 116, 139]; // slate-500
  const darkText: [number, number, number] = [15, 23, 42]; // slate-900
  const lightBg: [number, number, number] = [248, 250, 252]; // slate-50

  let y = margin;

  // Top Accent Banner
  doc.setFillColor(...accentColor);
  doc.rect(margin, y, contentWidth, 3, "F");
  y += 10;

  // Business Name & Document Header
  const businessName = businessProfile?.name || "ieWorkFlow Enterprise";
  const docTitle =
    documentType === "Invoice"
      ? "OFFICIAL INVOICE"
      : documentType === "Quote"
      ? "SERVICE QUOTATION"
      : `${documentType.toUpperCase()}`;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...darkText);
  doc.text(businessName, margin, y);

  doc.setFontSize(16);
  doc.setTextColor(...accentColor);
  doc.text(docTitle, pageWidth - margin, y, { align: "right" });

  y += 6;

  // Business Sub-info / Document Number & Date
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);

  const businessAddress = businessProfile?.address || "Headquarters & Operations Center";
  const businessContact = [businessProfile?.email, businessProfile?.phone].filter(Boolean).join(" | ");

  doc.text(businessAddress, margin, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...darkText);
  doc.text(`Ref No: #${jobOrder.jobOrderNumber || jobOrder.id}`, pageWidth - margin, y, { align: "right" });

  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...mutedText);
  if (businessContact) {
    doc.text(businessContact, margin, y);
  }
  const dateStr = jobOrder.date ? new Date(jobOrder.date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : new Date().toLocaleDateString();
  doc.text(`Date: ${dateStr}`, pageWidth - margin, y, { align: "right" });

  y += 5;
  if (jobOrder.deadline) {
    const deadlineStr = new Date(jobOrder.deadline).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    doc.text(`Target Deadline: ${deadlineStr}`, pageWidth - margin, y, { align: "right" });
  }

  y += 8;

  // Horizontal separator line
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // "Bill To" & "Order Details" Cards
  const colWidth = (contentWidth - 6) / 2;

  // Customer Card Background
  doc.setFillColor(...lightBg);
  doc.roundedRect(margin, y, colWidth, 36, 2, 2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.text("BILL TO / CLIENT DETAILS", margin + 4, y + 6);

  doc.setFontSize(11);
  doc.setTextColor(...darkText);
  doc.text(jobOrder.customerName || "Valued Client", margin + 4, y + 13);

  let custY = y + 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  if (jobOrder.contactPerson) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...darkText);
    doc.text("Attn / Contact:", margin + 4, custY);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...mutedText);
    doc.text(jobOrder.contactPerson, margin + 28, custY, { maxWidth: colWidth - 32 });
    custY += 5;
  }

  doc.setTextColor(...mutedText);
  if (jobOrder.customerAddress) {
    doc.text(jobOrder.customerAddress, margin + 4, custY, { maxWidth: colWidth - 8 });
  } else {
    doc.text("Client Account on File", margin + 4, custY);
  }

  // Order Details Card Background
  const col2X = margin + colWidth + 6;
  doc.setFillColor(...lightBg);
  doc.roundedRect(col2X, y, colWidth, 36, 2, 2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.text("JOB SPECIFICATION", col2X + 4, y + 6);

  let specY = y + 13;
  if (jobOrder.poNumber) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...darkText);
    doc.text("Client PO No:", col2X + 4, specY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...accentColor);
    doc.text(`${jobOrder.poNumber}`, col2X + 32, specY);
    specY += 5;
  }

  doc.setFontSize(9);
  doc.setTextColor(...darkText);
  doc.setFont("helvetica", "bold");
  doc.text(`Type:`, col2X + 4, specY);
  doc.setFont("helvetica", "normal");
  doc.text(`${jobOrder.type || "Standard Order"}`, col2X + 32, specY);
  specY += 5;

  doc.setFont("helvetica", "bold");
  doc.text(`Current Status:`, col2X + 4, specY);
  doc.setFont("helvetica", "normal");
  doc.text(`${jobOrder.status || "In Progress"}`, col2X + 32, specY);
  specY += 5;

  doc.setFont("helvetica", "bold");
  doc.text(`Payment Terms:`, col2X + 4, specY);
  doc.setFont("helvetica", "normal");
  doc.text(`${jobOrder.paymentStatus || "Unpaid"}`, col2X + 32, specY);

  y += 42;

  // Table Rows calculation
  const items = (jobOrder.items && jobOrder.items.length > 0)
    ? jobOrder.items
    : [
        {
          id: "item-default",
          serialNumber: "1",
          description: jobOrder.generalRemark || "General Services & Operations Fulfillment",
          quantity: 1,
          price: jobOrder.finalCost || 0,
          remark: "",
        },
      ];

  const hasPartNumber = items.some(it => it.partNumber && String(it.partNumber).trim() !== '');

  // Table Header
  doc.setFillColor(...primaryColor);
  doc.rect(margin, y, contentWidth, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);

  const colSn = margin + 4;
  const colPart = margin + 16;
  const colDesc = hasPartNumber ? margin + 42 : margin + 18;
  const colQty = margin + 105;
  const colPrice = margin + 135;
  const colTotal = pageWidth - margin - 4;

  doc.text("S/N", colSn, y + 5.5);
  if (hasPartNumber) {
    doc.text("Part #", colPart, y + 5.5);
  }
  doc.text("Equipment / Service Description", colDesc, y + 5.5);
  doc.text("Qty", colQty, y + 5.5, { align: "center" });
  doc.text("Unit Price", colPrice, y + 5.5, { align: "right" });
  doc.text("Total", colTotal, y + 5.5, { align: "right" });

  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  let subtotal = 0;

  items.forEach((item, index) => {
    const isAlt = index % 2 === 1;
    const qty = Number(item.quantity) || 1;
    const price = Number(item.price) || 0;
    const lineTotal = qty * price;
    subtotal += lineTotal;

    const rowHeight = 8;

    if (isAlt) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }

    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setTextColor(...darkText);
    doc.text(String(item.serialNumber || index + 1), colSn, y + 5.5);

    if (hasPartNumber) {
      doc.text(String(item.partNumber || "—").slice(0, 14), colPart, y + 5.5);
    }

    const descText = item.description || "Service item";
    doc.text(descText.slice(0, hasPartNumber ? 36 : 48), colDesc, y + 5.5);

    doc.text(String(qty), colQty, y + 5.5, { align: "center" });
    doc.text(formatCurrency(price, currency), colPrice, y + 5.5, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(formatCurrency(lineTotal, currency), colTotal, y + 5.5, { align: "right" });
    doc.setFont("helvetica", "normal");

    y += rowHeight;

    // Safety check for multi-page overflow
    if (y > pageHeight - 65) {
      doc.addPage();
      y = margin;
    }
  });

  y += 6;

  // Calculation & Totals Section
  const grandTotal = jobOrder.finalCost && jobOrder.finalCost > 0 ? jobOrder.finalCost : subtotal;
  const totalPaid = (jobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const balanceDue = Math.max(0, grandTotal - totalPaid);

  const totalsBoxX = pageWidth - margin - 80;
  const totalsBoxWidth = 80;

  doc.setFillColor(...lightBg);
  doc.roundedRect(totalsBoxX, y, totalsBoxWidth, 38, 2, 2, "F");

  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.setFont("helvetica", "normal");
  doc.text("Subtotal:", totalsBoxX + 6, y + 8);
  doc.setTextColor(...darkText);
  doc.text(formatCurrency(grandTotal, currency), pageWidth - margin - 6, y + 8, { align: "right" });

  doc.setTextColor(...mutedText);
  doc.text("Total Paid:", totalsBoxX + 6, y + 16);
  doc.setTextColor(16, 185, 129); // green
  doc.text(`- ${formatCurrency(totalPaid, currency)}`, pageWidth - margin - 6, y + 16, { align: "right" });

  doc.setDrawColor(226, 232, 240);
  doc.line(totalsBoxX + 6, y + 21, pageWidth - margin - 6, y + 21);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...darkText);
  doc.text("Balance Due:", totalsBoxX + 6, y + 30);
  doc.setTextColor(...accentColor);
  doc.text(formatCurrency(balanceDue, currency), pageWidth - margin - 6, y + 30, { align: "right" });

  // Notes & Instructions on Left side of totals
  const notesWidth = totalsBoxX - margin - 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.text("PAYMENT INSTRUCTIONS & NOTES", margin, y + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...mutedText);
  const instructions = [
    "1. Payments can be completed via Direct Wire Transfer or Cashier.",
    `2. Please quote Job Order #${jobOrder.jobOrderNumber} on all remittance advice.`,
    `3. Generated and audited automatically by ieWorkFlow Operations AI.`,
  ];
  instructions.forEach((line, idx) => {
    doc.text(line, margin, y + 15 + idx * 5, { maxWidth: notesWidth });
  });

  y += 48;

  // Footer / Signatures
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageHeight - 25, pageWidth - margin, pageHeight - 25);

  doc.setFontSize(8);
  doc.setTextColor(...mutedText);
  doc.text("Thank you for your business!", margin, pageHeight - 18);
  doc.text("Authorized Signature & Stamp: ______________________", pageWidth - margin, pageHeight - 18, { align: "right" });
  doc.text(`Generated on ${new Date().toLocaleString()} | Page 1 of 1`, pageWidth / 2, pageHeight - 10, { align: "center" });

  return doc;
}

/**
 * Triggers an instant download of the Job Order PDF in the browser.
 */
export function downloadJobOrderPdf(
  jobOrder: JobOrder,
  documentType: "Invoice" | "Quote" | "Waybill" | "Full Report" = "Invoice",
  currency: string = "$",
  businessProfile?: Business | null
): string {
  const doc = generateJobOrderPdf(jobOrder, documentType, currency, businessProfile);
  const filename = `${documentType}-${jobOrder.jobOrderNumber || jobOrder.id}.pdf`;
  doc.save(filename);
  return filename;
}
