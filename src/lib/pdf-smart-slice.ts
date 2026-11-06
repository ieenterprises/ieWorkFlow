import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

export interface SmartPdfOptions {
    margin?: number; // margin in mm, default 10
    scale?: number;  // canvas scale, default 1.5 (balance of sharpness & compact size)
    format?: string; // default 'a4'
    orientation?: 'p' | 'portrait' | 'l' | 'landscape';
    addPageNumbers?: boolean; // default true
    imageType?: 'JPEG' | 'PNG'; // default 'JPEG' for 90%+ file compression
    imageQuality?: number; // default 0.82 (clear text while keeping file size small)
}

/**
 * Helper to calculate the top, bottom, left, width and height of a child element
 * relative to the target container element, robust to viewport scrolls,
 * transforms, and offscreen layouts.
 */
function getElementRelativeCoords(el: HTMLElement, container: HTMLElement) {
    const cRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();

    // BCR-based relative position
    const bcrTop = elRect.top - cRect.top;
    const bcrLeft = elRect.left - cRect.left;
    const bcrWidth = elRect.width;
    const bcrHeight = elRect.height;
    const bcrBottom = bcrTop + bcrHeight;

    // OffsetParent-based relative position (immune to viewport scroll / offscreen clipping)
    let offsetTop = 0;
    let offsetLeft = 0;
    let curr: HTMLElement | null = el;
    while (curr && curr !== container && curr !== document.body) {
        offsetTop += curr.offsetTop;
        offsetLeft += curr.offsetLeft;
        curr = curr.offsetParent as HTMLElement | null;
    }
    const offsetHeight = el.offsetHeight;
    const offsetWidth = el.offsetWidth;
    const offsetBottom = offsetTop + offsetHeight;

    // Use BCR if it has non-zero height and meaningful top coordinate, else fallback to offsetParent
    const top = (bcrHeight > 0 && Math.abs(bcrTop) > 0.01) ? bcrTop : offsetTop;
    const left = (bcrWidth > 0 && Math.abs(bcrLeft) > 0.01) ? bcrLeft : offsetLeft;
    const height = (bcrHeight > 0) ? bcrHeight : offsetHeight;
    const width = (bcrWidth > 0) ? bcrWidth : offsetWidth;
    const bottom = top + height;

    return { top, bottom, left, width, height };
}

interface TableSliceInfo {
    tableEl: HTMLElement;
    top: number;
    bottom: number;
    left: number;
    width: number;
    height: number;
    theadEl: HTMLElement | null;
    theadTop: number;
    theadHeight: number;
    firstRowTop: number;
}

interface PageSlice {
    yStart: number;
    yEnd: number;
    repeatHeaderTable?: TableSliceInfo | null;
}

/**
 * Intelligently renders an HTML element into a multi-page jsPDF instance.
 * - Table self-aware: seamlessly detects multi-page tables, prevents splitting
 *   table rows in half, repeats table column headers (thead) on continuation pages,
 *   and ensures table content never touches margins awkwardly.
 * - Element self-aware: prevents splitting atomic cards, totals, headings, and signatures.
 */
export async function renderElementToSmartJsPdf(
    element: HTMLElement,
    options: SmartPdfOptions = {}
): Promise<jsPDF> {
    const margin = options.margin ?? 10;
    const scale = options.scale ?? 1.5;
    const orientation = options.orientation ?? 'p';
    const format = options.format ?? 'a4';
    const addPageNumbers = options.addPageNumbers ?? true;
    const imageType = options.imageType ?? 'JPEG';
    const imageQuality = options.imageQuality ?? 0.82;
    const mimeType = imageType === 'JPEG' ? 'image/jpeg' : 'image/png';

    // 1. Render element to high-res canvas via html2canvas
    const canvas = await html2canvas(element, {
        scale,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
    });

    // 2. Setup jsPDF page metrics
    const pdf = new jsPDF(orientation, 'mm', format);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const usableWidth = pdfWidth - (margin * 2);
    const usableHeight = pdfHeight - (margin * 2);

    const elementRect = element.getBoundingClientRect();
    const totalHeightPx = element.scrollHeight || element.offsetHeight || elementRect.height;
    const totalWidthPx = element.scrollWidth || element.offsetWidth || elementRect.width;
    const mmPerPx = usableWidth / (totalWidthPx || 1);
    const maxPageHeightPx = usableHeight / (mmPerPx || 1);

    // 3. Detect all tables and their header regions for table self-awareness
    const tables: TableSliceInfo[] = Array.from(element.querySelectorAll<HTMLElement>('table')).map(tableEl => {
        const tableCoords = getElementRelativeCoords(tableEl, element);
        const theadEl = tableEl.querySelector<HTMLElement>('thead') || tableEl.querySelector<HTMLElement>('tr:first-child');
        let theadTop = tableCoords.top;
        let theadHeight = 0;

        if (theadEl) {
            const theadCoords = getElementRelativeCoords(theadEl, element);
            theadTop = theadCoords.top;
            theadHeight = theadCoords.height;
        }

        const firstRowEl = tableEl.querySelector<HTMLElement>('tbody tr:first-child') || tableEl.querySelectorAll<HTMLElement>('tr')[1];
        let firstRowTop = theadTop + theadHeight;
        if (firstRowEl) {
            firstRowTop = getElementRelativeCoords(firstRowEl, element).top;
        }

        return {
            tableEl,
            top: tableCoords.top,
            bottom: tableCoords.bottom,
            left: tableCoords.left,
            width: tableCoords.width,
            height: tableCoords.height,
            theadEl,
            theadTop,
            theadHeight,
            firstRowTop,
        };
    }).filter(t => t.height > 10);

    // 4. Find atomic elements that should NEVER be split across page boundaries
    const rawCandidates = Array.from(element.querySelectorAll<HTMLElement>(
        'tr, [style*="break-inside: avoid"], [style*="page-break-inside: avoid"], .break-inside-avoid, [data-break-inside-avoid], h1, h2, h3, h4, h5, h6, .border, .rounded, p'
    ));

    const candidateElements = rawCandidates.filter(el => {
        if (el === element) return false;

        const tag = el.tagName.toLowerCase();
        // Skip table structural containers (only row `tr` is atomic)
        if (tag === 'table' || tag === 'tbody' || tag === 'thead' || tag === 'tfoot') {
            return false;
        }

        // If this element contains child candidate blocks (e.g. child rows or child cards),
        // it is a composite wrapper that CAN be paginated between its children.
        const hasChildCandidate = el.querySelector('tr, [style*="break-inside: avoid"], [style*="page-break-inside: avoid"], .break-inside-avoid, .border');
        if (hasChildCandidate) {
            return false;
        }

        const coords = getElementRelativeCoords(el, element);
        // Exclude elements larger than 75% of page height from forcing a single-page cut
        if (coords.height > maxPageHeightPx * 0.75) {
            return false;
        }

        // Exclude zero-height or un-rendered elements
        if (coords.height <= 2) {
            return false;
        }

        return true;
    });

    // 5. Calculate smart page slicing boundaries with Table Awareness
    const pageSlices: PageSlice[] = [];
    let currentY = 0;

    while (currentY < totalHeightPx) {
        // Check if currentY starts inside an ongoing table that needs its thead repeated
        const activeTable = tables.find(t =>
            t.theadHeight > 0 &&
            currentY > (t.firstRowTop - 2) &&
            currentY < (t.bottom - 4)
        );

        // If activeTable exists, reserve its header height so continuation rows fit comfortably
        const headerBudgetPx = activeTable ? activeTable.theadHeight : 0;
        const usablePageHeightPx = maxPageHeightPx - headerBudgetPx;

        let tentativeEnd = currentY + usablePageHeightPx;

        // If the remaining content comfortably fits on the current page, finalize
        if (tentativeEnd >= totalHeightPx - 4) {
            pageSlices.push({
                yStart: currentY,
                yEnd: totalHeightPx,
                repeatHeaderTable: activeTable ?? null
            });
            break;
        }

        // Check if ANY atomic element straddles the page boundary
        let bestCutY = tentativeEnd;
        let cutFound = false;

        // Advance at least 15% of page height to prevent infinite loops
        const minAdvance = currentY + (usablePageHeightPx * 0.15);

        for (const el of candidateElements) {
            const { top, bottom } = getElementRelativeCoords(el, element);

            if (top < tentativeEnd && bottom > tentativeEnd) {
                // Cut right before this element begins
                let proposedCut = Math.floor(top);

                // Orphan header prevention:
                // If proposedCut falls inside a table before any data rows can render,
                // push the table start to the next page instead of leaving a lone header!
                const parentTable = tables.find(t => top >= t.top && bottom <= t.bottom);
                if (parentTable && proposedCut <= parentTable.firstRowTop + 4) {
                    proposedCut = Math.floor(parentTable.top) - 4;
                }

                if (proposedCut > minAdvance) {
                    if (!cutFound || proposedCut < bestCutY) {
                        bestCutY = proposedCut;
                        cutFound = true;
                    }
                }
            }
        }

        const finalEnd = cutFound ? bestCutY : tentativeEnd;
        pageSlices.push({
            yStart: currentY,
            yEnd: finalEnd,
            repeatHeaderTable: activeTable ?? null
        });
        currentY = finalEnd;
    }

    // 6. Draw each sliced canvas page cleanly into jsPDF
    const scaleRatioY = canvas.height / (totalHeightPx || 1);

    for (let pIdx = 0; pIdx < pageSlices.length; pIdx++) {
        const { yStart, yEnd, repeatHeaderTable } = pageSlices[pIdx];
        const sliceHeightPx = yEnd - yStart;
        if (sliceHeightPx <= 0) continue;

        const repeatH = repeatHeaderTable ? repeatHeaderTable.theadHeight : 0;
        const canvasRepeatH = Math.round(repeatH * scaleRatioY);
        const canvasSliceYStart = Math.round(yStart * scaleRatioY);
        const canvasBodySliceH = Math.min(
            canvas.height - canvasSliceYStart,
            Math.round(sliceHeightPx * scaleRatioY)
        );

        if (canvasBodySliceH <= 0 && canvasRepeatH <= 0) continue;

        const totalCanvasSliceH = canvasRepeatH + canvasBodySliceH;
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = totalCanvasSliceH;

        const sliceCtx = sliceCanvas.getContext('2d');
        if (sliceCtx) {
            sliceCtx.fillStyle = '#ffffff';
            sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);

            // A. If this continuation page continues an ongoing table, repeat its header at the top
            if (repeatHeaderTable && canvasRepeatH > 0) {
                const theadCanvasYStart = Math.round(repeatHeaderTable.theadTop * scaleRatioY);
                sliceCtx.drawImage(
                    canvas,
                    0, theadCanvasYStart, canvas.width, canvasRepeatH,
                    0, 0, canvas.width, canvasRepeatH
                );
            }

            // B. Draw the body content slice immediately below the repeated header
            sliceCtx.drawImage(
                canvas,
                0, canvasSliceYStart, canvas.width, canvasBodySliceH,
                0, canvasRepeatH, canvas.width, canvasBodySliceH
            );
        }

        const sliceImgData = sliceCanvas.toDataURL(mimeType, imageQuality);
        const sliceMmHeight = (totalCanvasSliceH * usableWidth) / canvas.width;

        if (pIdx > 0) {
            pdf.addPage();
        }

        pdf.addImage(sliceImgData, imageType, margin, margin, usableWidth, sliceMmHeight, undefined, 'FAST');
    }

    // 7. Add subtle page numbers if multi-page
    const totalPages = typeof (pdf as any).getNumberOfPages === 'function'
        ? (pdf as any).getNumberOfPages()
        : (Array.isArray(pdf.internal.pages) ? Math.max(1, pdf.internal.pages.length - 1) : 1);
    if (addPageNumbers && totalPages > 1) {
        for (let i = 1; i <= totalPages; i++) {
            pdf.setPage(i);
            pdf.setFontSize(8);
            pdf.setTextColor(128, 128, 128);
            const pageText = `Page ${i} of ${totalPages}`;
            const textWidth = pdf.getTextWidth(pageText);
            pdf.text(pageText, pdfWidth - margin - textWidth, pdfHeight - (margin / 2));
        }
    }

    return pdf;
}
