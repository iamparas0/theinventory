import * as XLSX from 'xlsx';
import type { DocumentSheet, InventoryRow, WorkbookState } from '../types/sheet';
import {
  computeBalanceQty,
  computeTotalScopeQty,
  DEFAULT_INVENTORY_COLUMNS,
  makeId,
} from './sheetLogic';

export interface ImportResult {
  sheets: DocumentSheet[];
  summary: string;
}

function normalizeCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function parseWorksheetToDocumentSheet(sheetName: string, ws: XLSX.WorkSheet): DocumentSheet {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  let bannerTitle = 'IMPORTED INVENTORY SHEET';
  let blockLabel = 'BLOCK - IMPORTED';
  let gpLabel = `GP - ${sheetName.toUpperCase()}`;
  let headerRowIdx = -1;

  for (let r = 0; r < Math.min(matrix.length, 10); r++) {
    const rowVals = matrix[r].map(normalizeCell).filter(Boolean);
    if (rowVals.length === 0) continue;
    const joined = rowVals.join(' ');
    if (r === 0 && rowVals.length <= 2) {
      bannerTitle = joined;
      continue;
    }
    if (joined.toLowerCase().includes('block') || joined.toLowerCase().includes('gp')) {
      blockLabel = rowVals[0] || blockLabel;
      if (rowVals[1]) gpLabel = rowVals[1];
      continue;
    }
    if (
      joined.toLowerCase().includes('sr. no') ||
      joined.toLowerCase().includes('item description') ||
      joined.toLowerCase().includes('description')
    ) {
      headerRowIdx = r;
      break;
    }
  }

  let dataStartIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 1;
  // Check if there is a secondary sub-header row (Used Qty / Make & Model / Serial Number)
  if (headerRowIdx >= 0 && matrix[headerRowIdx + 1]) {
    const nextJoined = matrix[headerRowIdx + 1].map(normalizeCell).join(' ').toLowerCase();
    if (nextJoined.includes('used qty') || nextJoined.includes('make & model')) {
      dataStartIdx = headerRowIdx + 2;
    }
  }

  const rows: InventoryRow[] = [];
  let leftName = '';
  let leftDate = '';
  let rightName = '';
  let rightDate = '';

  for (let r = dataStartIdx; r < matrix.length; r++) {
    const cells = matrix[r].map(normalizeCell);
    if (cells.every((c) => !c)) continue;

    const firstLower = cells[0].toLowerCase();
    if (
      firstLower.includes('representative') ||
      firstLower === 'name' ||
      firstLower === 'sign' ||
      firstLower === 'date'
    ) {
      if (firstLower === 'name') {
        leftName = cells[1] || leftName;
        rightName = cells[5] || cells[4] || rightName;
      } else if (firstLower === 'date') {
        leftDate = cells[1] || leftDate;
        rightDate = cells[5] || cells[4] || rightDate;
      }
      continue;
    }

    const srNo = cells[0] || '';
    const desc = cells[1] || '';

    // If Sr No & Desc are empty but Make/Serial exist, append as sub-component to previous row
    if (!srNo && !desc && rows.length > 0 && (cells[5] || cells[6])) {
      const prev = rows[rows.length - 1];
      const rawSerial = cells[6] || '';
      const colonIdx = rawSerial.indexOf(':');
      const componentLabel = colonIdx > 0 ? rawSerial.slice(0, colonIdx).trim() : '';
      const serialNumber = colonIdx > 0 ? rawSerial.slice(colonIdx + 1).trim() : rawSerial;
      prev.usedSubComponents.push({
        id: makeId('sub'),
        makeAndModel: cells[5] || prev.usedMakeModel,
        componentLabel,
        serialNumber,
      });
      continue;
    }

    const importedUsed = cells[4] || '';
    const importedScope = cells[3] || '';
    const importedBal =
      cells[7] !== ''
        ? cells[7]
        : importedScope
          ? computeBalanceQty(importedScope, importedUsed || '0')
          : '';
    const resolvedUsed = importedUsed || (importedBal ? '0' : '');
    const resolvedScope = computeTotalScopeQty(resolvedUsed, importedBal) || importedScope || '0';

    rows.push({
      id: makeId('row'),
      srNo: srNo || String(rows.length + 1),
      description: desc || cells[0] || 'Imported Item',
      unit: cells[2] || 'Nos',
      totalScope: resolvedScope,
      usedQty: resolvedUsed || '0',
      usedMakeModel: cells[5] || '',
      usedSerialNumber: cells[6] || '',
      usedSubComponents: [],
      balanceQty: importedBal || '0',
      balanceMakeModel: cells[8] || '',
      balanceSerialNumber: cells[9] || '',
      remark: cells[10] || '',
      shaded: false,
    });
  }

  return {
    id: makeId('sheet'),
    name: sheetName,
    kind: bannerTitle.toLowerCase().includes('certificate') ? 'certificate' : 'inventory',
    bannerTitle,
    themeId: 'bharatnet-teal',
    autoCalcScope: true,
    autoCalcBalance: false,
    showWatermark: false,
    watermarkText: 'Page 1',
    metadata: {
      blockLabel,
      gpLabel,
      documentRef: `IMP-${Math.floor(1000 + Math.random() * 9000)}`,
      locationCode: '',
    },
    columnLabels: { ...DEFAULT_INVENTORY_COLUMNS },
    rows,
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: leftName,
      signatureDataUrl: '',
      date: leftDate,
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: rightName,
      signatureDataUrl: '',
      date: rightDate,
    },
    updatedAt: new Date().toISOString(),
  };
}

export async function importFromFile(file: File): Promise<ImportResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as Partial<WorkbookState & DocumentSheet>;
    if (Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
      const cloned = parsed.sheets.map((s) => ({
        ...s,
        id: makeId('sheet'),
        updatedAt: new Date().toISOString(),
      }));
      return {
        sheets: cloned,
        summary: `Imported ${cloned.length} sheet(s) from JSON workbook.`,
      };
    }
    if (Array.isArray(parsed.rows)) {
      const single: DocumentSheet = {
        ...(parsed as DocumentSheet),
        id: makeId('sheet'),
        updatedAt: new Date().toISOString(),
      };
      return {
        sheets: [single],
        summary: `Imported "${single.name}" from JSON.`,
      };
    }
    throw new Error('JSON file does not match InfraSheet workbook or sheet structure.');
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const importedSheets: DocumentSheet[] = [];

  for (const name of wb.SheetNames) {
    if (name === 'Workbook Summary') continue;
    const ws = wb.Sheets[name];
    if (!ws) continue;
    importedSheets.push(parseWorksheetToDocumentSheet(name, ws));
  }

  if (importedSheets.length === 0) {
    throw new Error('No readable worksheets were found in the uploaded file.');
  }

  return {
    sheets: importedSheets,
    summary: `Imported ${importedSheets.length} sheet(s) from ${file.name}.`,
  };
}
