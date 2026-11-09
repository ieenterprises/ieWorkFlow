import jsPDF from "jspdf";
import type { JobOrder, Business } from "./types";

export interface WorkshopRegisterOptions {
  dateRangeText?: string;
  businessProfile?: Business | null;
  generatedByName?: string;
}

export interface WorkshopRegisterItemRow {
  sn: number;
  jobOrderNumber: string;
  dateStr: string;
  customerName: string;
  partNumber: string;
  description: string;
  serialNumber?: string;
  orderQuantity: number;
  completedQuantity: number;
  deliveredQuantity: number;
  onGroundQuantity: number;
  status: string;
  remark?: string;
}

/**
 * Extracts and normalizes item rows across a list of job orders for workshop crosscheck.
 * Guarantees NO prices or financials are included.
 */
export function extractWorkshopRegisterRows(jobOrders: JobOrder[]): {
  rows: WorkshopRegisterItemRow[];
  totals: {
    totalJobs: number;
    totalLineItems: number;
    totalOrderQty: number;
    totalCompletedQty: number;
    totalDeliveredQty: number;
    totalOnGroundQty: number;
  };
} {
  const rows: WorkshopRegisterItemRow[] = [];
  let totalOrderQty = 0;
  let totalCompletedQty = 0;
  let totalDeliveredQty = 0;
  let totalOnGroundQty = 0;

  let snCounter = 1;

  for (const jo of jobOrders) {
    const joNum = jo.jobOrderNumber || jo.id || "—";
    const dateFormatted = jo.date
      ? new Date(jo.date).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";
    const customer = jo.customerName || "—";

    const items = jo.items && jo.items.length > 0 ? jo.items : [];

    if (items.length === 0) {
      // If a job order has no specific items listed, create a single entry
      const isDelivered = (jo.status as string) === "Delivered" || (jo.status as string) === "Billed";
      rows.push({
        sn: snCounter++,
        jobOrderNumber: joNum,
        dateStr: dateFormatted,
        customerName: customer,
        partNumber: "—",
        description: jo.generalRemark || "General Service / Job Order",
        orderQuantity: 1,
        completedQuantity: jo.isTreated ? 1 : 0,
        deliveredQuantity: isDelivered ? 1 : 0,
        onGroundQuantity: isDelivered ? 0 : 1,
        status: jo.status || "In Progress",
        remark: jo.generalRemark,
      });
      totalOrderQty += 1;
      if (jo.isTreated) totalCompletedQty += 1;
      if (isDelivered) {
        totalDeliveredQty += 1;
      } else {
        totalOnGroundQty += 1;
      }
      continue;
    }

    for (const it of items) {
      const orderQty = Number(it.quantity) || 1;
      const completedQty =
        it.completedQuantity !== undefined
          ? Number(it.completedQuantity)
          : it.isCompleted
          ? orderQty
          : 0;

      const deliveredQty =
        it.waybilledQuantity !== undefined
          ? Number(it.waybilledQuantity)
          : it.waybilled
          ? orderQty
          : 0;

      const onGroundQty = Math.max(0, orderQty - deliveredQty);

      let itemStatus = "In Workshop";
      if (deliveredQty >= orderQty) {
        itemStatus = "Delivered";
      } else if (deliveredQty > 0) {
        itemStatus = `Partial Del. (${deliveredQty}/${orderQty})`;
      } else if (completedQty >= orderQty) {
        itemStatus = "On Ground (Ready)";
      } else if (completedQty > 0) {
        itemStatus = `In Progress (${completedQty}/${orderQty})`;
      } else if (jo.status) {
        itemStatus = jo.status;
      }

      let desc = it.description || "Equipment / Item";
      if (it.serialNumber && it.serialNumber.trim()) {
        desc += ` (S/N: ${it.serialNumber.trim()})`;
      }

      rows.push({
        sn: snCounter++,
        jobOrderNumber: joNum,
        dateStr: dateFormatted,
        customerName: customer,
        partNumber: it.partNumber && it.partNumber.trim() ? it.partNumber.trim() : "—",
        description: desc,
        serialNumber: it.serialNumber,
        orderQuantity: orderQty,
        completedQuantity: completedQty,
        deliveredQuantity: deliveredQty,
        onGroundQuantity: onGroundQty,
        status: itemStatus,
        remark: it.remark,
      });

      totalOrderQty += orderQty;
      totalCompletedQty += completedQty;
      totalDeliveredQty += deliveredQty;
      totalOnGroundQty += onGroundQty;
    }
  }

  return {
    rows,
    totals: {
      totalJobs: jobOrders.length,
      totalLineItems: rows.length,
      totalOrderQty,
      totalCompletedQty,
      totalDeliveredQty,
      totalOnGroundQty,
    },
  };
}

/**
 * Generates an official Landscape A4 Workshop & Delivery Crosscheck Manifest PDF.
 * Contains NO financial numbers or prices.
 */
export function generateWorkshopRegisterPdf(
  jobOrders: JobOrder[],
  options: WorkshopRegisterOptions = {}
): jsPDF {
  const { dateRangeText, businessProfile, generatedByName } = options;
  const { rows, totals } = extractWorkshopRegisterRows(jobOrders);

  // Landscape A4: 297mm x 210mm
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 297;
  const pageHeight = 210;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 273mm

  // Palette
  const primaryColor: [number, number, number] = [15, 23, 42]; // slate-900
  const headerBg: [number, number, number] = [30, 41, 59]; // slate-800
  const headerText: [number, number, number] = [255, 255, 255];
  const borderGray: [number, number, number] = [203, 213, 225]; // slate-300
  const zebraBg: [number, number, number] = [248, 250, 252]; // slate-50
  const accentTeal: [number, number, number] = [13, 148, 136]; // teal-600
  const alertAmber: [number, number, number] = [217, 119, 6]; // amber-600
  const textDark: [number, number, number] = [30, 41, 59];
  const textMuted: [number, number, number] = [100, 116, 139];

  interface RegisterColumn {
    key: string;
    header: string;
    width: number;
    align: "center" | "left" | "right";
  }

  // Column definitions (Sum must equal 273mm)
  const columns: RegisterColumn[] = [
    { key: "sn", header: "S/N", width: 10, align: "center" },
    { key: "dateStr", header: "Date", width: 22, align: "left" },
    { key: "jobOrderNumber", header: "Job Order #", width: 26, align: "left" },
    { key: "customerName", header: "Customer / Client", width: 45, align: "left" },
    { key: "partNumber", header: "Part No.", width: 20, align: "left" },
    { key: "description", header: "Item / Equipment Description", width: 64, align: "left" },
    { key: "orderQuantity", header: "Qty", width: 12, align: "center" },
    { key: "completedQuantity", header: "Done", width: 16, align: "center" },
    { key: "deliveredQuantity", header: "Deliv.", width: 16, align: "center" },
    { key: "onGroundQuantity", header: "Ground", width: 16, align: "center" },
    { key: "remark", header: "Remark", width: 26, align: "center" },
  ];

  let currentY = margin;

  const renderHeader = (isFirstPage: boolean) => {
    if (isFirstPage) {
      // Top colored bar
      doc.setFillColor(...accentTeal);
      doc.rect(margin, currentY, contentWidth, 3, "F");
      currentY += 8;

      // Business Name & Title
      const companyName = businessProfile?.name || "ieWorkFlow Enterprise";
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(...primaryColor);
      doc.text(companyName, margin, currentY);

      doc.setFontSize(14);
      doc.setTextColor(...accentTeal);
      doc.text("WORKSHOP & DELIVERY CROSSCHECK REGISTER", pageWidth - margin, currentY, {
        align: "right",
      });
      currentY += 5;

      // Subtitle details
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...textMuted);

      const contactLine = [
        businessProfile?.address,
        businessProfile?.phone,
        businessProfile?.email,
      ]
        .filter(Boolean)
        .join(" | ");
      if (contactLine) {
        doc.text(contactLine, margin, currentY);
      }

      const generatedDateStr = new Date().toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      const generatedInfo = `Generated: ${generatedDateStr}${
        generatedByName ? ` by ${generatedByName}` : ""
      }`;
      doc.text(generatedInfo, pageWidth - margin, currentY, { align: "right" });
      currentY += 4.5;

      // Filter Range & Purpose Banner
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...primaryColor);
      const filterText = `Filter Period: ${dateRangeText || "All Active Records"}  |  Crosscheck Manifest for Workshop, Deliveries & Equipment on Ground (Prices Excluded)`;
      doc.text(filterText, margin, currentY);
      currentY += 6;

      // KPI Summary Badges Box
      doc.setFillColor(...zebraBg);
      doc.setDrawColor(...borderGray);
      doc.roundedRect(margin, currentY, contentWidth, 12, 1.5, 1.5, "FD");

      const badgeY = currentY + 4.5;
      const kpis = [
        { label: "Total Jobs", value: totals.totalJobs.toString() },
        { label: "Line Items", value: totals.totalLineItems.toString() },
        { label: "Total Ordered Qty", value: totals.totalOrderQty.toString() },
        { label: "Workshop Done Qty", value: totals.totalCompletedQty.toString() },
        { label: "Delivered / Waybilled", value: totals.totalDeliveredQty.toString() },
        {
          label: "Still On Ground",
          value: totals.totalOnGroundQty.toString(),
          highlight: totals.totalOnGroundQty > 0,
        },
      ];

      const kpiColWidth = contentWidth / kpis.length;
      kpis.forEach((kpi, idx) => {
        const xPos = margin + idx * kpiColWidth + kpiColWidth / 2;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...textMuted);
        doc.text(kpi.label, xPos, badgeY, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        if (kpi.highlight) {
          doc.setTextColor(...alertAmber);
        } else {
          doc.setTextColor(...primaryColor);
        }
        doc.text(kpi.value, xPos, badgeY + 5, { align: "center" });
      });

      currentY += 16;
    } else {
      // Continuation Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...textMuted);
      doc.text(
        `WORKSHOP & DELIVERY CROSSCHECK REGISTER (Continued) — Filter: ${dateRangeText || "Active Range"}`,
        margin,
        currentY
      );
      currentY += 5;
    }

    // Table Column Header Bar
    const headerHeight = 7;
    doc.setFillColor(...headerBg);
    doc.rect(margin, currentY, contentWidth, headerHeight, "F");

    let colX = margin;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...headerText);

    columns.forEach((col) => {
      const textX =
        col.align === "center"
          ? colX + col.width / 2
          : col.align === "right"
          ? colX + col.width - 2
          : colX + 2;
      doc.text(col.header, textX, currentY + 4.8, { align: col.align });
      colX += col.width;
    });

    currentY += headerHeight;
  };

  renderHeader(true);

  // Render Table Rows
  doc.setFont("helvetica", "normal");
  const rowLineHeight = 3.6;
  const paddingY = 2;

  rows.forEach((row, rowIndex) => {
    // Calculate required height based on wrapped text in customer, description and remark
    const customerLines = doc.splitTextToSize(row.customerName, columns[3].width - 4);
    const descLines = doc.splitTextToSize(row.description, columns[5].width - 4);
    const partLines = doc.splitTextToSize(row.partNumber, columns[4].width - 4);
    const remarkText = (row.remark && row.remark.trim()) ? row.remark.trim() : (row.status || "");
    const remarkLines = doc.splitTextToSize(remarkText, columns[10].width - 5);

    const maxLines = Math.max(
      customerLines.length,
      descLines.length,
      partLines.length,
      remarkLines.length,
      1
    );
    const rowHeight = Math.max(7.5, maxLines * rowLineHeight + paddingY * 2);

    // Check if row exceeds page height (leaving 25mm for signature on last page or footer)
    if (currentY + rowHeight > pageHeight - margin - 15) {
      doc.addPage();
      currentY = margin;
      renderHeader(false);
    }

    // Zebra striping
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...zebraBg);
      doc.rect(margin, currentY, contentWidth, rowHeight, "F");
    }

    // Bottom border for row
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.15);
    doc.line(margin, currentY + rowHeight, margin + contentWidth, currentY + rowHeight);

    // Text rendering
    let colX = margin;
    const textStartY = currentY + paddingY + 2.8;

    columns.forEach((col) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...textDark);

      if (col.key === "sn") {
        doc.text(row.sn.toString(), colX + col.width / 2, textStartY, { align: "center" });
      } else if (col.key === "dateStr") {
        doc.text(row.dateStr, colX + 2, textStartY);
      } else if (col.key === "jobOrderNumber") {
        doc.setFont("helvetica", "bold");
        doc.text(row.jobOrderNumber, colX + 2, textStartY);
      } else if (col.key === "customerName") {
        doc.text(customerLines, colX + 2, textStartY);
      } else if (col.key === "partNumber") {
        doc.setFont("helvetica", row.partNumber !== "—" ? "bold" : "normal");
        doc.text(partLines, colX + 2, textStartY);
      } else if (col.key === "description") {
        doc.text(descLines, colX + 2, textStartY);
      } else if (col.key === "orderQuantity") {
        doc.setFont("helvetica", "bold");
        doc.text(row.orderQuantity.toString(), colX + col.width / 2, textStartY, {
          align: "center",
        });
      } else if (col.key === "completedQuantity") {
        // Done Box
        const boxW = 10;
        const boxH = 5;
        const boxX = colX + (col.width - boxW) / 2;
        const boxY = currentY + (rowHeight - boxH) / 2;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(148, 163, 184); // slate-400
        doc.setLineWidth(0.25);
        doc.roundedRect(boxX, boxY, boxW, boxH, 0.8, 0.8, "FD");

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...textDark);
        doc.text(row.completedQuantity.toString(), boxX + boxW / 2, boxY + boxH / 2 + 1.2, { align: "center" });
      } else if (col.key === "deliveredQuantity") {
        // Deliv Box
        const boxW = 10;
        const boxH = 5;
        const boxX = colX + (col.width - boxW) / 2;
        const boxY = currentY + (rowHeight - boxH) / 2;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(148, 163, 184); // slate-400
        doc.setLineWidth(0.25);
        doc.roundedRect(boxX, boxY, boxW, boxH, 0.8, 0.8, "FD");

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...textDark);
        doc.text(row.deliveredQuantity.toString(), boxX + boxW / 2, boxY + boxH / 2 + 1.2, { align: "center" });
      } else if (col.key === "onGroundQuantity") {
        // Ground Box
        const boxW = 10;
        const boxH = 5;
        const boxX = colX + (col.width - boxW) / 2;
        const boxY = currentY + (rowHeight - boxH) / 2;
        doc.setFillColor(255, 255, 255);
        if (row.onGroundQuantity > 0) {
          doc.setDrawColor(217, 119, 6); // alert amber
        } else {
          doc.setDrawColor(148, 163, 184);
        }
        doc.setLineWidth(0.25);
        doc.roundedRect(boxX, boxY, boxW, boxH, 0.8, 0.8, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        if (row.onGroundQuantity > 0) {
          doc.setTextColor(...alertAmber);
        } else {
          doc.setTextColor(...textDark);
        }
        doc.text(row.onGroundQuantity.toString(), boxX + boxW / 2, boxY + boxH / 2 + 1.2, { align: "center" });
      } else if (col.key === "remark") {
        // Remark Box
        const boxW = col.width - 3;
        const boxH = Math.max(5, rowHeight - 2.6);
        const boxX = colX + 1.5;
        const boxY = currentY + (rowHeight - boxH) / 2;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(148, 163, 184); // slate-400
        doc.setLineWidth(0.25);
        doc.roundedRect(boxX, boxY, boxW, boxH, 0.8, 0.8, "FD");

        if (remarkText) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.5);
          doc.setTextColor(...textDark);
          doc.text(remarkLines, boxX + 1.5, boxY + 3.2);
        }
      }

      colX += col.width;
    });

    currentY += rowHeight;
  });

  // Check if sign-off box fits on current page (needs 25mm)
  if (currentY + 28 > pageHeight - margin - 10) {
    doc.addPage();
    currentY = margin + 10;
  } else {
    currentY += 8;
  }

  // Crosscheck Sign-off Block
  doc.setDrawColor(...borderGray);
  doc.setFillColor(...zebraBg);
  doc.roundedRect(margin, currentY, contentWidth, 20, 1.5, 1.5, "FD");

  const signColWidth = contentWidth / 3;
  const signs = [
    { title: "WORKSHOP SUPERVISOR", sub: "Crosschecked & Verified On Ground" },
    { title: "LOGISTICS / DISPATCH OFFICER", sub: "Confirmed Deliveries & Waybills" },
    { title: "OPERATIONS / QA-QC MANAGER", sub: "Review & Sign-Off Authorization" },
  ];

  signs.forEach((s, idx) => {
    const startX = margin + idx * signColWidth + 4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...primaryColor);
    doc.text(s.title, startX, currentY + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(...textMuted);
    doc.text(s.sub, startX, currentY + 8.5);

    doc.setDrawColor(180, 190, 205);
    doc.line(startX, currentY + 16, startX + signColWidth - 10, currentY + 16);

    doc.setFontSize(6);
    doc.text("Sign / Date: __________________________", startX, currentY + 18.5);
  });

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...textMuted);

    // Left
    doc.text(
      "ieWorkFlow Workshop Delivery Register — Confidential Internal Operations Document",
      margin,
      pageHeight - 6
    );

    // Right: Page X of Y
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 6, {
      align: "right",
    });
  }

  return doc;
}
