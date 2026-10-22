import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

export interface SmartPdfOptions {
    margin?: number; // margin in mm, default 10
    scale?: number;  // canvas scale, default 2
    format?: string; // default 'a4'
    orientation?: 'p' | 'portrait' | 'l' | 'landscape';
}

/**
 * Helper to calculate the top, bottom, and height of a child element
 * relative to the target container element, robust to viewport scrolls,
 * transforms, and offscreen layouts.
 */
function getElementRelativeCoords(el: HTMLElement, container: HTMLElement) {
    const cRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();

    // BCR-based relative position
    const bcrTop = elRect.top - cRect.top;
    const bcrHeight = elRect.height;
    const bcrBottom = bcrTop + bcrHeight;

    // OffsetParent-based relative position (immune to viewport scroll / offscreen clipping)
    let offsetTop = 0;
    let curr: HTMLElement | null = el;
    while (curr && curr !== container && curr !== document.body) {
        offsetTop += curr.offsetTop;
        curr = curr.offsetParent as HTMLElement | null;
    }
    const offsetHeight = el.offsetHeight;
    const offsetBottom = offsetTop + offsetHeight;

    // Use BCR if it has non-zero height and meaningful top coordinate, else fallback to offsetParent
    const top = (bcrHeight > 0 && Math.abs(bcrTop) > 0.01) ? bcrTop : offsetTop;
    const height = (bcrHeight > 0) ? bcrHeight : offsetHeight;
    const bottom = (bcrHeight > 0 && Math.abs(bcrBottom) > 0.01) ? bcrBottom : offsetBottom;

    return { top, bottom, height };
}

/**
 * Intelligently renders an HTML element into a multi-page jsPDF instance.
 * Identifies indivisible blocks (table rows, individual cards, headings,
 * financial summaries, signature blocks) and ensures that if an element
 * straddles a page boundary, it is pushed cleanly to the start of the next page
 * instead of being sliced in half horizontally across pages.
 */
export async function renderElementToSmartJsPdf(
    element: HTMLElement,
    options: SmartPdfOptions = {}
): Promise<jsPDF> {
    const margin = options.margin ?? 10;
    const scale = options.scale ?? 2;
    const orientation = options.orientation ?? 'p';
    const format = options.format ?? 'a4';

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

    // 3. Find atomic elements that should NEVER be split across page boundaries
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

    // 4. Calculate smart page slicing boundaries
    const pageSlices: { yStart: number; yEnd: number }[] = [];
    let currentY = 0;

    while (currentY < totalHeightPx) {
        let tentativeEnd = currentY + maxPageHeightPx;

        // If the remaining content comfortably fits on the current page, finalize
        if (tentativeEnd >= totalHeightPx - 4) {
            pageSlices.push({ yStart: currentY, yEnd: totalHeightPx });
            break;
        }

        // Check if ANY atomic element straddles the page boundary (top < tentativeEnd && bottom > tentativeEnd)
        let bestCutY = tentativeEnd;
        let cutFound = false;

        // Advance at least 15% of page height to prevent infinite loops
        const minAdvance = currentY + (maxPageHeightPx * 0.15);

        for (const el of candidateElements) {
            const { top, bottom } = getElementRelativeCoords(el, element);

            if (top < tentativeEnd && bottom > tentativeEnd) {
                // Cut right before this element begins, with a 4px breathing buffer
                const proposedCut = Math.floor(top) - 4;

                if (proposedCut > minAdvance) {
                    if (!cutFound || proposedCut < bestCutY) {
                        bestCutY = proposedCut;
                        cutFound = true;
                    }
                }
            }
        }

        const finalEnd = cutFound ? bestCutY : tentativeEnd;
        pageSlices.push({ yStart: currentY, yEnd: finalEnd });
        currentY = finalEnd;
    }

    // 5. Draw each sliced canvas page cleanly into jsPDF
    const scaleRatioY = canvas.height / (totalHeightPx || 1);

    for (let pIdx = 0; pIdx < pageSlices.length; pIdx++) {
        const { yStart, yEnd } = pageSlices[pIdx];
        const sliceHeightPx = yEnd - yStart;
        if (sliceHeightPx <= 0) continue;

        const canvasYStart = Math.round(yStart * scaleRatioY);
        const canvasSliceHeight = Math.min(
            canvas.height - canvasYStart,
            Math.round(sliceHeightPx * scaleRatioY)
        );

        if (canvasSliceHeight <= 0) continue;

        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = canvasSliceHeight;
        const sliceCtx = sliceCanvas.getContext('2d');
        if (sliceCtx) {
            sliceCtx.fillStyle = '#ffffff';
            sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sliceCtx.drawImage(
                canvas,
                0, canvasYStart, canvas.width, canvasSliceHeight,
                0, 0, canvas.width, canvasSliceHeight
            );
        }

        const sliceImgData = sliceCanvas.toDataURL('image/png');
        const sliceMmHeight = (canvasSliceHeight * usableWidth) / canvas.width;

        if (pIdx > 0) {
            pdf.addPage();
        }

        pdf.addImage(sliceImgData, 'PNG', margin, margin, usableWidth, sliceMmHeight);
    }

    return pdf;
}
