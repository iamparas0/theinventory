import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type { DocumentSheet, ExportFormat, ExportOptions, WorkbookState } from '../types/sheet';
import { computeSheetMetrics, resolveRowQuantities } from './sheetLogic';
import { buildStandaloneHtml, groupSubComponents, renderSheetToSvg } from './svgRenderer';

function sanitizeFilename(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'infrasheet_export'
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildSheetMatrixForExcel(sheet: DocumentSheet): {
  aoa: (string | number)[][];
  merges: XLSX.Range[];
} {
  const aoa: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];

  // Row 0: Banner Title
  aoa.push([sheet.bannerTitle, '', '', '', '', '', '', '', '', '', '']);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 10 } });

  // Row 1: Block & GP Metadata
  const metaTitle = [sheet.metadata.blockLabel, sheet.metadata.gpLabel, sheet.metadata.documentRef]
    .filter(Boolean)
    .join('   ');
  aoa.push([metaTitle, '', '', '', '', '', '', '', '', '', '']);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 10 } });

  let headerRowIdx = 2;
  if (sheet.kind === 'certificate' && sheet.metadata.certificateStatement) {
    aoa.push([sheet.metadata.certificateStatement, '', '', '', '', '', '', '', '', '', '']);
    merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: 10 } });
    headerRowIdx = 3;
  }

  // Two-row hierarchical header
  aoa.push([
    sheet.columnLabels.srNo,
    sheet.columnLabels.description,
    sheet.columnLabels.unit,
    sheet.columnLabels.totalScope,
    sheet.columnLabels.usedGroupTitle,
    '',
    '',
    sheet.columnLabels.balanceGroupTitle,
    '',
    '',
    sheet.columnLabels.remark,
  ]);
  aoa.push([
    '',
    '',
    '',
    '',
    sheet.columnLabels.usedQty,
    sheet.columnLabels.usedMakeModel,
    sheet.columnLabels.usedSerialNumber,
    sheet.columnLabels.balanceQty,
    sheet.columnLabels.balanceMakeModel,
    sheet.columnLabels.balanceSerialNumber,
    '',
  ]);

  // Vertical header merges
  for (const colIdx of [0, 1, 2, 3, 10]) {
    merges.push({ s: { r: headerRowIdx, c: colIdx }, e: { r: headerRowIdx + 1, c: colIdx } });
  }
  // Horizontal group merges
  merges.push({ s: { r: headerRowIdx, c: 4 }, e: { r: headerRowIdx, c: 6 } });
  merges.push({ s: { r: headerRowIdx, c: 7 }, e: { r: headerRowIdx, c: 9 } });

  // Data rows (expand nested sub-components with row merges just like the screenshot)
  for (const row of sheet.rows) {
    const eff = resolveRowQuantities(row, sheet);

    if (row.usedSubComponents.length === 0) {
      aoa.push([
        row.srNo,
        row.description,
        row.unit,
        eff.totalScope,
        eff.usedQty,
        row.usedMakeModel,
        row.usedSerialNumber,
        eff.balanceQty,
        row.balanceMakeModel,
        row.balanceSerialNumber,
        row.remark,
      ]);
    } else {
      const startRow = aoa.length;
      const count = row.usedSubComponents.length;
      row.usedSubComponents.forEach((sub, idx) => {
        aoa.push([
          idx === 0 ? row.srNo : '',
          idx === 0 ? row.description : '',
          idx === 0 ? row.unit : '',
          idx === 0 ? eff.totalScope : '',
          idx === 0 ? eff.usedQty : '',
          sub.makeAndModel,
          sub.componentLabel ? `${sub.componentLabel} : ${sub.serialNumber}` : sub.serialNumber,
          idx === 0 ? eff.balanceQty : '',
          idx === 0 ? row.balanceMakeModel : '',
          idx === 0 ? row.balanceSerialNumber : '',
          idx === 0 ? row.remark : '',
        ]);
      });

      if (count > 1) {
        for (const c of [0, 1, 2, 3, 4, 7, 8, 9, 10]) {
          merges.push({ s: { r: startRow, c }, e: { r: startRow + count - 1, c } });
        }
        // Merge contiguous Make & Model blocks
        let cursor = startRow;
        for (const grp of groupSubComponents(row.usedSubComponents)) {
          if (grp.entries.length > 1) {
            merges.push({
              s: { r: cursor, c: 5 },
              e: { r: cursor + grp.entries.length - 1, c: 5 },
            });
          }
          cursor += grp.entries.length;
        }
      }
    }
  }

  // Signatory block at bottom
  const sigStart = aoa.length;
  aoa.push([
    sheet.leftSignatory.roleTitle,
    '',
    '',
    '',
    sheet.rightSignatory.roleTitle,
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: sigStart, c: 0 }, e: { r: sigStart, c: 3 } });
  merges.push({ s: { r: sigStart, c: 4 }, e: { r: sigStart, c: 10 } });

  aoa.push([
    'NAME',
    sheet.leftSignatory.name,
    '',
    '',
    'NAME',
    sheet.rightSignatory.name,
    '',
    '',
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: sigStart + 1, c: 1 }, e: { r: sigStart + 1, c: 3 } });
  merges.push({ s: { r: sigStart + 1, c: 5 }, e: { r: sigStart + 1, c: 10 } });

  aoa.push([
    'SIGN',
    sheet.leftSignatory.signatureDataUrl ? '[Signed Digitally]' : '',
    '',
    '',
    'SIGN',
    sheet.rightSignatory.signatureDataUrl ? '[Signed Digitally]' : '',
    '',
    '',
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: sigStart + 2, c: 1 }, e: { r: sigStart + 2, c: 3 } });
  merges.push({ s: { r: sigStart + 2, c: 5 }, e: { r: sigStart + 2, c: 10 } });

  aoa.push([
    'DATE',
    sheet.leftSignatory.date,
    '',
    '',
    'DATE',
    sheet.rightSignatory.date,
    '',
    '',
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: sigStart + 3, c: 1 }, e: { r: sigStart + 3, c: 3 } });
  merges.push({ s: { r: sigStart + 3, c: 5 }, e: { r: sigStart + 3, c: 10 } });

  return { aoa, merges };
}

export function buildWorkbookXlsxBinary(
  sheets: DocumentSheet[],
  includeSummary = true
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const usedTabNames = new Set<string>();

  if (includeSummary && sheets.length > 0) {
    const summaryRows: (string | number)[][] = [
      [
        'Sheet Name',
        'Type',
        'Block',
        'GP / Site',
        'Doc Ref',
        'Items',
        'Total Scope',
        'Used Qty',
        'Balance Qty',
        'Completion %',
        'Serials Logged',
        'Signatures',
      ],
    ];
    for (const s of sheets) {
      const m = computeSheetMetrics(s);
      summaryRows.push([
        s.name,
        s.kind.toUpperCase(),
        s.metadata.blockLabel,
        s.metadata.gpLabel,
        s.metadata.documentRef,
        m.totalItems,
        m.totalScopeSum,
        m.usedQtySum,
        m.balanceQtySum,
        `${m.completionPercent}%`,
        m.serialCount,
        `${m.signedCount}/2`,
      ]);
    }
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
    summaryWs['!cols'] = [
      { wch: 24 },
      { wch: 13 },
      { wch: 22 },
      { wch: 22 },
      { wch: 20 },
      { wch: 9 },
      { wch: 12 },
      { wch: 11 },
      { wch: 12 },
      { wch: 13 },
      { wch: 14 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Workbook Summary');
    usedTabNames.add('Workbook Summary');
  }

  for (const sheet of sheets) {
    const { aoa, merges } = buildSheetMatrixForExcel(sheet);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = merges;
    ws['!cols'] = [
      { wch: 8 },
      { wch: 44 },
      { wch: 10 },
      { wch: 12 },
      { wch: 11 },
      { wch: 24 },
      { wch: 42 },
      { wch: 12 },
      { wch: 16 },
      { wch: 24 },
      { wch: 14 },
    ];

    // Excel tab names <= 31 chars and unique
    let tabName = sheet.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet';
    let suffix = 2;
    while (usedTabNames.has(tabName)) {
      const tag = `_${suffix++}`;
      tabName = tabName.slice(0, 31 - tag.length) + tag;
    }
    usedTabNames.add(tabName);
    XLSX.utils.book_append_sheet(wb, ws, tabName);
  }

  const output = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(output);
}

export function buildCsvString(
  sheet: DocumentSheet,
  options: Pick<ExportOptions, 'csvDelimiter' | 'includeMetadataInCsv'>
): string {
  const delim = options.csvDelimiter;
  const escapeCell = (val: string) => {
    const text = val ?? '';
    if (text.includes('"') || text.includes('\n') || text.includes('\r') || text.includes(delim)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const lines: string[] = [];
  if (options.includeMetadataInCsv) {
    lines.push([sheet.bannerTitle].map(escapeCell).join(delim));
    lines.push(
      [sheet.metadata.blockLabel, sheet.metadata.gpLabel, sheet.metadata.documentRef]
        .filter(Boolean)
        .map(escapeCell)
        .join(delim)
    );
  }

  const headers = [
    sheet.columnLabels.srNo,
    sheet.columnLabels.description,
    sheet.columnLabels.unit,
    sheet.columnLabels.totalScope,
    sheet.columnLabels.usedQty,
    sheet.columnLabels.usedMakeModel,
    sheet.columnLabels.usedSerialNumber,
    sheet.columnLabels.balanceQty,
    sheet.columnLabels.balanceMakeModel,
    sheet.columnLabels.balanceSerialNumber,
    sheet.columnLabels.remark,
  ];
  lines.push(headers.map(escapeCell).join(delim));

  for (const row of sheet.rows) {
    const eff = resolveRowQuantities(row, sheet);

    if (row.usedSubComponents.length === 0) {
      lines.push(
        [
          row.srNo,
          row.description,
          row.unit,
          eff.totalScope,
          eff.usedQty,
          row.usedMakeModel,
          row.usedSerialNumber,
          eff.balanceQty,
          row.balanceMakeModel,
          row.balanceSerialNumber,
          row.remark,
        ]
          .map(escapeCell)
          .join(delim)
      );
    } else {
      row.usedSubComponents.forEach((sub, idx) => {
        lines.push(
          [
            row.srNo,
            row.description,
            row.unit,
            idx === 0 ? eff.totalScope : '',
            idx === 0 ? eff.usedQty : '',
            sub.makeAndModel,
            sub.componentLabel ? `${sub.componentLabel}: ${sub.serialNumber}` : sub.serialNumber,
            idx === 0 ? eff.balanceQty : '',
            idx === 0 ? row.balanceMakeModel : '',
            idx === 0 ? row.balanceSerialNumber : '',
            idx === 0 ? row.remark : '',
          ]
            .map(escapeCell)
            .join(delim)
        );
      });
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

async function svgToCanvas(
  svgString: string,
  width: number,
  height: number,
  scale: number
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Could not acquire 2D canvas context'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG document'));
    };

    img.src = url;
  });
}

export async function runExport(
  format: ExportFormat,
  activeSheet: DocumentSheet,
  workbook: WorkbookState,
  options: ExportOptions
): Promise<void> {
  const targetSheets = options.scope === 'workbook' ? workbook.sheets : [activeSheet];
  const baseName =
    options.scope === 'workbook'
      ? 'InfraSheet_Workbook'
      : sanitizeFilename(`${activeSheet.name}_${activeSheet.metadata.gpLabel || ''}`);

  if (format === 'xlsx') {
    const binary = buildWorkbookXlsxBinary(targetSheets, options.includeSummaryInExcel);
    const blob = new Blob([binary as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownload(blob, `${baseName}.xlsx`);
    return;
  }

  if (format === 'json') {
    const payload = options.scope === 'workbook' ? workbook : activeSheet;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${baseName}.json`);
    return;
  }

  if (format === 'csv') {
    const csv = buildCsvString(activeSheet, options);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, `${sanitizeFilename(activeSheet.name)}.csv`);
    return;
  }

  if (format === 'svg') {
    const { svg } = renderSheetToSvg(activeSheet, {
      includeSignatures: options.includeSignatures,
      includeWatermark: options.includeWatermark,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${sanitizeFilename(activeSheet.name)}.svg`);
    return;
  }

  if (format === 'html') {
    const html = buildStandaloneHtml(activeSheet, {
      includeSignatures: options.includeSignatures,
      includeWatermark: options.includeWatermark,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, `${sanitizeFilename(activeSheet.name)}.html`);
    return;
  }

  if (format === 'png' || format === 'jpeg') {
    const { svg, width, height } = renderSheetToSvg(activeSheet, {
      includeSignatures: options.includeSignatures,
      includeWatermark: options.includeWatermark,
    });
    const canvas = await svgToCanvas(svg, width, height, options.imageScale);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mime, 0.96);
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    triggerDownload(blob, `${sanitizeFilename(activeSheet.name)}.${format === 'png' ? 'png' : 'jpg'}`);
    return;
  }

  if (format === 'pdf') {
    const pdf = new jsPDF({
      orientation: options.orientation,
      unit: 'mm',
      format: options.pageSize,
    });

    for (let i = 0; i < targetSheets.length; i++) {
      const sheet = targetSheets[i];
      if (i > 0) {
        pdf.addPage(options.pageSize, options.orientation);
      }
      const { svg, width, height } = renderSheetToSvg(sheet, {
        includeSignatures: options.includeSignatures,
        includeWatermark: options.includeWatermark,
      });
      const canvas = await svgToCanvas(svg, width, height, Math.max(2, options.imageScale));
      const imgData = canvas.toDataURL('image/png', 1.0);

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const ratio = Math.min(availW / width, availH / height);
      const drawW = width * ratio;
      const drawH = height * ratio;
      const offsetX = margin + (availW - drawW) / 2;
      const offsetY = margin;

      pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
    }

    pdf.save(`${baseName}.pdf`);
  }
}
