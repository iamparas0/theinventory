import type { DocumentSheet, InventoryRow, SubComponentEntry } from '../types/sheet';
import { resolveRowQuantities, THEME_PRESETS } from './sheetLogic';

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  if (!text) return [''];
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current += ' ' + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

interface SubGroup {
  makeAndModel: string;
  entries: SubComponentEntry[];
}

export function groupSubComponents(entries: SubComponentEntry[]): SubGroup[] {
  const groups: SubGroup[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.makeAndModel === entry.makeAndModel) {
      last.entries.push(entry);
    } else {
      groups.push({ makeAndModel: entry.makeAndModel, entries: [entry] });
    }
  }
  return groups;
}

export interface SvgRenderOptions {
  includeSignatures?: boolean;
  includeWatermark?: boolean;
}

export function renderSheetToSvg(
  sheet: DocumentSheet,
  options: SvgRenderOptions = {}
): { svg: string; width: number; height: number } {
  const includeSignatures = options.includeSignatures ?? true;
  const includeWatermark = options.includeWatermark ?? sheet.showWatermark;
  const theme = THEME_PRESETS[sheet.themeId] ?? THEME_PRESETS['bharatnet-teal'];

  const totalWidth = 1480;
  // Column widths summing to 1480
  const cols = [
    { key: 'srNo', w: 62 },
    { key: 'description', w: 280 },
    { key: 'unit', w: 72 },
    { key: 'totalScope', w: 76 },
    { key: 'usedQty', w: 74 },
    { key: 'usedMake', w: 186 },
    { key: 'usedSerial', w: 300 },
    { key: 'balQty', w: 80 },
    { key: 'balMake', w: 110 },
    { key: 'balSerial', w: 150 },
    { key: 'remark', w: 90 },
  ];

  const colX: number[] = [];
  let accX = 0;
  for (const c of cols) {
    colX.push(accX);
    accX += c.w;
  }

  const bannerH = 38;
  const metaH = 26;
  const certStmtLines =
    sheet.kind === 'certificate' && sheet.metadata.certificateStatement
      ? wrapTextLines(sheet.metadata.certificateStatement, 150)
      : [];
  const certStmtH = certStmtLines.length > 0 ? certStmtLines.length * 16 + 14 : 0;
  const headerTopH = 24;
  const headerSubH = 24;
  const headerStartY = bannerH + metaH + certStmtH;

  // Compute row heights
  const rowMetrics = sheet.rows.map((row: InventoryRow) => {
    const descLines = wrapTextLines(row.description, 42);
    const usedMakeLines = wrapTextLines(row.usedMakeModel, 24);
    const usedSerialLines = wrapTextLines(row.usedSerialNumber, 36);
    const balMakeLines = wrapTextLines(row.balanceMakeModel, 14);
    const balSerialLines = wrapTextLines(row.balanceSerialNumber, 19);
    const remarkLines = wrapTextLines(row.remark, 12);

    const subRows = row.usedSubComponents.length;
    const subHeight = subRows > 0 ? subRows * 24 : 0;
    const textHeight =
      Math.max(
        descLines.length,
        usedMakeLines.length,
        usedSerialLines.length,
        balMakeLines.length,
        balSerialLines.length,
        remarkLines.length,
        1
      ) *
        16 +
      14;

    const h = Math.max(30, textHeight, subHeight);
    return {
      row,
      h,
      descLines,
      usedMakeLines,
      usedSerialLines,
      balMakeLines,
      balSerialLines,
      remarkLines,
    };
  });

  const bodyHeight = rowMetrics.reduce((sum, r) => sum + r.h, 0);
  const sigHeaderH = includeSignatures ? 28 : 0;
  const sigRowH = includeSignatures ? 26 : 0;
  const sigBoxH = includeSignatures ? 68 : 0;
  const sigDateH = includeSignatures ? 26 : 0;
  const sigTotalH = includeSignatures ? sigHeaderH + sigRowH + sigBoxH + sigDateH : 0;

  const totalHeight = headerStartY + headerTopH + headerSubH + bodyHeight + sigTotalH + 2;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" font-family="Arial, Helvetica, sans-serif">`
  );
  parts.push(`<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#FFFFFF"/>`);

  // Banner
  parts.push(`<rect x="0" y="0" width="${totalWidth}" height="${bannerH}" fill="${theme.headerBg}"/>`);
  parts.push(
    `<text x="${totalWidth / 2}" y="25" text-anchor="middle" fill="${theme.headerText}" font-size="18" font-weight="700" letter-spacing="0.4">${escapeXml(
      sheet.bannerTitle
    )}</text>`
  );

  // Meta sub-banner
  parts.push(
    `<rect x="0" y="${bannerH}" width="${totalWidth}" height="${metaH}" fill="${theme.subHeaderBg}" stroke="${theme.borderColor}" stroke-width="1"/>`
  );
  const metaText = [sheet.metadata.blockLabel, sheet.metadata.gpLabel, sheet.metadata.documentRef]
    .filter(Boolean)
    .join('   ·   ');
  parts.push(
    `<text x="${totalWidth / 2}" y="${bannerH + 17}" text-anchor="middle" fill="${theme.subHeaderText}" font-size="13" font-weight="700">${escapeXml(
      metaText
    )}</text>`
  );

  // Optional certificate statement
  if (certStmtH > 0) {
    parts.push(
      `<rect x="0" y="${bannerH + metaH}" width="${totalWidth}" height="${certStmtH}" fill="#F8FAFC" stroke="${theme.borderColor}" stroke-width="1"/>`
    );
    certStmtLines.forEach((line, idx) => {
      parts.push(
        `<text x="${totalWidth / 2}" y="${bannerH + metaH + 17 + idx * 16}" text-anchor="middle" fill="#1E293B" font-size="12" font-style="italic">${escapeXml(
          line
        )}</text>`
      );
    });
  }

  // Table header background
  parts.push(
    `<rect x="0" y="${headerStartY}" width="${totalWidth}" height="${headerTopH + headerSubH}" fill="${theme.subHeaderBg}" stroke="${theme.borderColor}" stroke-width="1"/>`
  );

  // Rowspan 2 headers: 0,1,2,3 and 10
  const rowspanCols = [
    { idx: 0, label: sheet.columnLabels.srNo },
    { idx: 1, label: sheet.columnLabels.description },
    { idx: 2, label: sheet.columnLabels.unit },
    { idx: 3, label: sheet.columnLabels.totalScope },
    { idx: 10, label: sheet.columnLabels.remark },
  ];
  for (const rc of rowspanCols) {
    const x = colX[rc.idx];
    const w = cols[rc.idx].w;
    parts.push(
      `<rect x="${x}" y="${headerStartY}" width="${w}" height="${headerTopH + headerSubH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${x + w / 2}" y="${headerStartY + 29}" text-anchor="middle" fill="${theme.subHeaderText}" font-size="12" font-weight="700">${escapeXml(
        rc.label
      )}</text>`
    );
  }

  // Grouped headers
  const usedGroupX = colX[4];
  const usedGroupW = cols[4].w + cols[5].w + cols[6].w;
  parts.push(
    `<rect x="${usedGroupX}" y="${headerStartY}" width="${usedGroupW}" height="${headerTopH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${usedGroupX + usedGroupW / 2}" y="${headerStartY + 16}" text-anchor="middle" fill="${theme.subHeaderText}" font-size="12" font-weight="700">${escapeXml(
      sheet.columnLabels.usedGroupTitle
    )}</text>`
  );

  const balGroupX = colX[7];
  const balGroupW = cols[7].w + cols[8].w + cols[9].w;
  parts.push(
    `<rect x="${balGroupX}" y="${headerStartY}" width="${balGroupW}" height="${headerTopH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${balGroupX + balGroupW / 2}" y="${headerStartY + 16}" text-anchor="middle" fill="${theme.subHeaderText}" font-size="12" font-weight="700">${escapeXml(
      sheet.columnLabels.balanceGroupTitle
    )}</text>`
  );

  const subHeaders = [
    { idx: 4, label: sheet.columnLabels.usedQty },
    { idx: 5, label: sheet.columnLabels.usedMakeModel },
    { idx: 6, label: sheet.columnLabels.usedSerialNumber },
    { idx: 7, label: sheet.columnLabels.balanceQty },
    { idx: 8, label: sheet.columnLabels.balanceMakeModel },
    { idx: 9, label: sheet.columnLabels.balanceSerialNumber },
  ];
  for (const sh of subHeaders) {
    const x = colX[sh.idx];
    const w = cols[sh.idx].w;
    parts.push(
      `<rect x="${x}" y="${headerStartY + headerTopH}" width="${w}" height="${headerSubH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${x + w / 2}" y="${headerStartY + headerTopH + 16}" text-anchor="middle" fill="${theme.subHeaderText}" font-size="11.5" font-weight="700">${escapeXml(
        sh.label
      )}</text>`
    );
  }

  // Body rows
  let cursorY = headerStartY + headerTopH + headerSubH;
  for (const rm of rowMetrics) {
    const { row, h } = rm;
    const eff = resolveRowQuantities(row, sheet);
    const effectiveTotalScope = eff.totalScope;
    const effectiveUsed = eff.usedQty;
    const effectiveBalance = eff.balanceQty;

    // Shaded cells for Sr. No. & Description if row.shaded
    if (row.shaded) {
      parts.push(
        `<rect x="${colX[0]}" y="${cursorY}" width="${cols[0].w + cols[1].w}" height="${h}" fill="${theme.shadedRowBg}"/>`
      );
    }

    // Draw cell borders for outer columns
    for (let i = 0; i < cols.length; i++) {
      // Skip inner divider if subcomponents occupy cols 5 & 6
      parts.push(
        `<rect x="${colX[i]}" y="${cursorY}" width="${cols[i].w}" height="${h}" fill="none" stroke="${theme.borderColor}" stroke-width="0.9"/>`
      );
    }

    const drawCenteredLines = (colIdx: number, lines: string[], bold = false, italic = false) => {
      const cx = colX[colIdx] + cols[colIdx].w / 2;
      const lineH = 15;
      const blockH = lines.length * lineH;
      const startY = cursorY + (h - blockH) / 2 + 11.5;
      lines.forEach((line, i) => {
        parts.push(
          `<text x="${cx}" y="${startY + i * lineH}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="${
            bold ? '700' : '400'
          }" font-style="${italic ? 'italic' : 'normal'}">${escapeXml(line)}</text>`
        );
      });
    };

    drawCenteredLines(0, [row.srNo], false, Boolean(row.shaded));
    drawCenteredLines(1, rm.descLines, false, Boolean(row.shaded));
    drawCenteredLines(2, [row.unit]);
    drawCenteredLines(3, [effectiveTotalScope], true);
    drawCenteredLines(4, [effectiveUsed], true);

    if (row.usedSubComponents.length > 0) {
      const subH = h / row.usedSubComponents.length;
      const groups = groupSubComponents(row.usedSubComponents);
      let subCursorY = cursorY;

      for (const grp of groups) {
        const grpH = grp.entries.length * subH;
        parts.push(
          `<rect x="${colX[5]}" y="${subCursorY}" width="${cols[5].w}" height="${grpH}" fill="#FFFFFF" stroke="${theme.borderColor}" stroke-width="0.8"/>`
        );
        const makeLines = wrapTextLines(grp.makeAndModel, 24);
        const startY = subCursorY + (grpH - makeLines.length * 14) / 2 + 10.5;
        makeLines.forEach((l, li) => {
          parts.push(
            `<text x="${colX[5] + cols[5].w / 2}" y="${startY + li * 14}" text-anchor="middle" fill="#0F172A" font-size="11" font-weight="700">${escapeXml(
              l
            )}</text>`
          );
        });

        for (const sub of grp.entries) {
          parts.push(
            `<rect x="${colX[6]}" y="${subCursorY}" width="${cols[6].w}" height="${subH}" fill="#FFFFFF" stroke="${theme.borderColor}" stroke-width="0.8"/>`
          );
          const labelW = 112;
          parts.push(
            `<line x1="${colX[6] + labelW}" y1="${subCursorY}" x2="${colX[6] + labelW}" y2="${
              subCursorY + subH
            }" stroke="${theme.borderColor}" stroke-width="0.6"/>`
          );
          parts.push(
            `<text x="${colX[6] + 6}" y="${subCursorY + subH / 2 + 4}" text-anchor="start" fill="#0F172A" font-size="10.5" font-weight="700">${escapeXml(
              sub.componentLabel ? `${sub.componentLabel} :` : ''
            )}</text>`
          );
          parts.push(
            `<text x="${colX[6] + labelW + 8}" y="${subCursorY + subH / 2 + 4}" text-anchor="start" fill="#0F172A" font-size="10.5" font-weight="700" font-family="monospace">${escapeXml(
              sub.serialNumber
            )}</text>`
          );
          subCursorY += subH;
        }
      }
    } else {
      drawCenteredLines(5, rm.usedMakeLines, true);
      drawCenteredLines(6, rm.usedSerialLines, true);
    }

    drawCenteredLines(7, [effectiveBalance], true);
    drawCenteredLines(8, rm.balMakeLines, true);
    drawCenteredLines(9, rm.balSerialLines, true);
    drawCenteredLines(10, rm.remarkLines);

    cursorY += h;
  }

  // Signatures block
  if (includeSignatures) {
    const splitX = colX[4]; // Align split near left third just like reference screenshot
    const leftW = splitX;
    const rightW = totalWidth - splitX;
    const labelColW = 70;

    // Header row
    parts.push(
      `<rect x="0" y="${cursorY}" width="${leftW}" height="${sigHeaderH}" fill="#FFFFFF" stroke="${theme.borderColor}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${leftW / 2}" y="${cursorY + 19}" text-anchor="middle" fill="#0F172A" font-size="14" font-weight="700">${escapeXml(
        sheet.leftSignatory.roleTitle
      )}</text>`
    );

    parts.push(
      `<rect x="${splitX}" y="${cursorY}" width="${rightW}" height="${sigHeaderH}" fill="#FFFFFF" stroke="${theme.borderColor}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${splitX + rightW / 2}" y="${cursorY + 19}" text-anchor="middle" fill="#0F172A" font-size="14" font-weight="700">${escapeXml(
        sheet.rightSignatory.roleTitle
      )}</text>`
    );
    cursorY += sigHeaderH;

    const drawSignatorySide = (
      x0: number,
      w: number,
      sig: DocumentSheet['leftSignatory'],
      yStart: number
    ) => {
      // NAME
      parts.push(
        `<rect x="${x0}" y="${yStart}" width="${labelColW}" height="${sigRowH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x0 + labelColW / 2}" y="${yStart + 17}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="700">NAME</text>`
      );
      parts.push(
        `<rect x="${x0 + labelColW}" y="${yStart}" width="${w - labelColW}" height="${sigRowH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x0 + labelColW + (w - labelColW) / 2}" y="${yStart + 17}" text-anchor="middle" fill="#0F172A" font-size="13" font-weight="700">${escapeXml(
          sig.name
        )}</text>`
      );

      // SIGN
      const ySign = yStart + sigRowH;
      parts.push(
        `<rect x="${x0}" y="${ySign}" width="${labelColW}" height="${sigBoxH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x0 + labelColW / 2}" y="${ySign + sigBoxH / 2 + 4}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="700">SIGN</text>`
      );
      parts.push(
        `<rect x="${x0 + labelColW}" y="${ySign}" width="${w - labelColW}" height="${sigBoxH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      if (sig.signatureDataUrl) {
        const imgW = 190;
        const imgH = 54;
        const imgX = x0 + labelColW + (w - labelColW - imgW) / 2;
        const imgY = ySign + (sigBoxH - imgH) / 2;
        parts.push(
          `<image href="${escapeXml(sig.signatureDataUrl)}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid meet"/>`
        );
      }

      // DATE
      const yDate = ySign + sigBoxH;
      parts.push(
        `<rect x="${x0}" y="${yDate}" width="${labelColW}" height="${sigDateH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x0 + labelColW / 2}" y="${yDate + 17}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="700">DATE</text>`
      );
      parts.push(
        `<rect x="${x0 + labelColW}" y="${yDate}" width="${w - labelColW}" height="${sigDateH}" fill="none" stroke="${theme.borderColor}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x0 + labelColW + (w - labelColW) / 2}" y="${yDate + 17}" text-anchor="middle" fill="#0F172A" font-size="12" font-weight="600">${escapeXml(
          sig.date
        )}</text>`
      );
    };

    drawSignatorySide(0, leftW, sheet.leftSignatory, cursorY);
    drawSignatorySide(splitX, rightW, sheet.rightSignatory, cursorY);
  }

  // Optional Watermark ("Page 1" or "CERTIFIED")
  if (includeWatermark && sheet.watermarkText.trim()) {
    parts.push(
      `<text x="${totalWidth / 2}" y="${totalHeight / 2 + 24}" text-anchor="middle" fill="#64748B" opacity="0.22" font-size="118" font-weight="700" pointer-events="none">${escapeXml(
        sheet.watermarkText
      )}</text>`
    );
  }

  parts.push('</svg>');
  return { svg: parts.join('\n'), width: totalWidth, height: totalHeight };
}

export function buildStandaloneHtml(
  sheet: DocumentSheet,
  options: SvgRenderOptions = {}
): string {
  const { svg } = renderSheetToSvg(sheet, options);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(sheet.bannerTitle)} — ${escapeXml(sheet.metadata.gpLabel || sheet.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #f1f5f9;
      font-family: Arial, Helvetica, sans-serif;
      display: flex;
      justify-content: center;
    }
    .sheet-frame {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
      max-width: 1480px;
      width: 100%;
    }
    .sheet-frame svg {
      display: block;
      width: 100%;
      height: auto;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet-frame { box-shadow: none; border: none; max-width: none; }
      @page { size: landscape; margin: 6mm; }
    }
  </style>
</head>
<body>
  <div class="sheet-frame">
    ${svg}
  </div>
</body>
</html>`;
}
