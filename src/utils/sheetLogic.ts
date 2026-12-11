import type {
  AuditIssue,
  DocumentSheet,
  InventoryRow,
  SerialIndexEntry,
  SheetColumnLabels,
  SheetSummaryMetrics,
  ThemePreset,
  ThemePresetId,
} from '../types/sheet';

export const THEME_PRESETS: Record<ThemePresetId, ThemePreset> = {
  'bharatnet-teal': {
    id: 'bharatnet-teal',
    name: 'BharatNet Teal',
    headerBg: '#0B4C6D',
    headerText: '#FFFFFF',
    subHeaderBg: '#D6EEF8',
    subHeaderText: '#0F172A',
    shadedRowBg: '#E5E7EB',
    borderColor: '#334155',
  },
  'executive-navy': {
    id: 'executive-navy',
    name: 'Executive Navy',
    headerBg: '#1E3A5F',
    headerText: '#FFFFFF',
    subHeaderBg: '#DBEAFE',
    subHeaderText: '#0F172A',
    shadedRowBg: '#F1F5F9',
    borderColor: '#334155',
  },
  'emerald-audit': {
    id: 'emerald-audit',
    name: 'Certificate Emerald',
    headerBg: '#14532D',
    headerText: '#FFFFFF',
    subHeaderBg: '#DCFCE7',
    subHeaderText: '#0F172A',
    shadedRowBg: '#F0FDF4',
    borderColor: '#334155',
  },
  'slate-mono': {
    id: 'slate-mono',
    name: 'Technical Slate',
    headerBg: '#1E293B',
    headerText: '#FFFFFF',
    subHeaderBg: '#E2E8F0',
    subHeaderText: '#0F172A',
    shadedRowBg: '#F1F5F9',
    borderColor: '#334155',
  },
};

export const DEFAULT_INVENTORY_COLUMNS: SheetColumnLabels = {
  srNo: 'Sr. No.',
  description: 'Item Description',
  unit: 'Unit',
  totalScope: 'Total Scope',
  usedGroupTitle: 'GP Used Qty Detailes',
  usedQty: 'Used Qty',
  usedMakeModel: 'Make & Model',
  usedSerialNumber: 'Serial Number',
  balanceGroupTitle: 'Balance Quantity',
  balanceQty: 'Balance Qty',
  balanceMakeModel: 'Make & Model',
  balanceSerialNumber: 'Serial Number',
  remark: 'Remark',
};

export const DEFAULT_CERTIFICATE_COLUMNS: SheetColumnLabels = {
  srNo: 'Clause / Sr.',
  description: 'Equipment / Verification Parameter',
  unit: 'Unit',
  totalScope: 'BoQ Qty',
  usedGroupTitle: 'Commissioned / Verified Details',
  usedQty: 'Verified Qty',
  usedMakeModel: 'OEM Make & Model',
  usedSerialNumber: 'Verified Serial / Test ID',
  balanceGroupTitle: 'Pending / Punch Points',
  balanceQty: 'Pending Qty',
  balanceMakeModel: 'Status / Grade',
  balanceSerialNumber: 'Observation / Notes',
  remark: 'Compliance',
};

export function parseNumericValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function computeTotalScopeQty(usedQty: string, balanceQty: string): string {
  const used = parseNumericValue(usedQty);
  const balance = parseNumericValue(balanceQty);
  if (used === null && balance === null) return '';
  return String((used ?? 0) + (balance ?? 0));
}

export function computeBalanceQty(totalScope: string, usedQty: string): string {
  const total = parseNumericValue(totalScope);
  const used = parseNumericValue(usedQty);
  if (total === null && used === null) return '';
  if (total === null) return '';
  if (used === null) return String(total);
  const diff = total - used;
  return String(diff);
}

export function isAutoCalcScopeEnabled(
  sheet: Pick<DocumentSheet, 'autoCalcScope'>
): boolean {
  return sheet.autoCalcScope !== false;
}

export function resolveRowQuantities(
  row: Pick<InventoryRow, 'totalScope' | 'usedQty' | 'balanceQty'>,
  sheetOrAutoScope: Pick<DocumentSheet, 'autoCalcScope' | 'autoCalcBalance'> | boolean = true
): { totalScope: string; usedQty: string; balanceQty: string } {
  const autoScope =
    typeof sheetOrAutoScope === 'boolean'
      ? sheetOrAutoScope
      : isAutoCalcScopeEnabled(sheetOrAutoScope);

  if (autoScope) {
    return {
      totalScope: computeTotalScopeQty(row.usedQty, row.balanceQty),
      usedQty: row.usedQty,
      balanceQty: row.balanceQty,
    };
  }

  const autoBalance =
    typeof sheetOrAutoScope === 'object' && sheetOrAutoScope.autoCalcBalance;

  return {
    totalScope: row.totalScope,
    usedQty: row.usedQty,
    balanceQty: autoBalance ? computeBalanceQty(row.totalScope, row.usedQty) : row.balanceQty,
  };
}

export function splitSerialLines(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '-');
}

export function extractRowSerials(row: InventoryRow): Array<{
  serial: string;
  bucket: 'used' | 'balance';
  makeModel: string;
  componentLabel?: string;
}> {
  const result: Array<{
    serial: string;
    bucket: 'used' | 'balance';
    makeModel: string;
    componentLabel?: string;
  }> = [];

  for (const serial of splitSerialLines(row.usedSerialNumber)) {
    result.push({
      serial,
      bucket: 'used',
      makeModel: row.usedMakeModel,
    });
  }

  for (const sub of row.usedSubComponents) {
    for (const serial of splitSerialLines(sub.serialNumber)) {
      result.push({
        serial,
        bucket: 'used',
        makeModel: sub.makeAndModel || row.usedMakeModel,
        componentLabel: sub.componentLabel,
      });
    }
  }

  for (const serial of splitSerialLines(row.balanceSerialNumber)) {
    result.push({
      serial,
      bucket: 'balance',
      makeModel: row.balanceMakeModel,
    });
  }

  return result;
}

export function computeSheetMetrics(sheet: DocumentSheet): SheetSummaryMetrics {
  let totalScopeSum = 0;
  let usedQtySum = 0;
  let balanceQtySum = 0;
  let serialCount = 0;

  for (const row of sheet.rows) {
    const eff = resolveRowQuantities(row, sheet);
    const scope = parseNumericValue(eff.totalScope);
    const used = parseNumericValue(eff.usedQty);
    const balance = parseNumericValue(eff.balanceQty);

    if (scope !== null) totalScopeSum += scope;
    if (used !== null) usedQtySum += used;
    if (balance !== null) balanceQtySum += balance;

    serialCount += extractRowSerials(row).length;
  }

  const completionPercent =
    totalScopeSum > 0 ? Math.min(100, Math.round((usedQtySum / totalScopeSum) * 100)) : 0;

  const signedCount =
    (sheet.leftSignatory.signatureDataUrl.trim() ? 1 : 0) +
    (sheet.rightSignatory.signatureDataUrl.trim() ? 1 : 0);

  return {
    totalItems: sheet.rows.length,
    totalScopeSum,
    usedQtySum,
    balanceQtySum,
    completionPercent,
    serialCount,
    signedCount,
  };
}

export function buildSerialIndex(sheets: DocumentSheet[]): SerialIndexEntry[] {
  const entries: SerialIndexEntry[] = [];
  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      for (const item of extractRowSerials(row)) {
        entries.push({
          serial: item.serial,
          sheetId: sheet.id,
          sheetName: sheet.name,
          rowId: row.id,
          srNo: row.srNo,
          description: row.description,
          bucket: item.bucket,
          makeModel: item.makeModel,
          componentLabel: item.componentLabel,
        });
      }
    }
  }
  return entries;
}

export function auditWorkbook(sheets: DocumentSheet[]): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const serialOccurrences = new Map<string, SerialIndexEntry[]>();

  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      const eff = resolveRowQuantities(row, sheet);
      const scope = parseNumericValue(eff.totalScope);
      const used = parseNumericValue(eff.usedQty);
      const effectiveBalance = parseNumericValue(eff.balanceQty);

      if (scope !== null && used !== null && effectiveBalance !== null) {
        if (used + effectiveBalance !== scope) {
          issues.push({
            id: `qty-${sheet.id}-${row.id}`,
            sheetId: sheet.id,
            sheetName: sheet.name,
            rowId: row.id,
            srNo: row.srNo,
            severity: 'error',
            category: 'qty-mismatch',
            message: `Row ${row.srNo || '—'}: Used (${used}) + Balance (${effectiveBalance}) does not equal Total Scope (${scope}).`,
          });
        }
      }

      const rowSerials = extractRowSerials(row);
      const usedSerials = rowSerials.filter((s) => s.bucket === 'used');
      const balanceSerials = rowSerials.filter((s) => s.bucket === 'balance');

      if (used !== null && used > 0 && usedSerials.length === 0) {
        issues.push({
          id: `missing-used-serial-${sheet.id}-${row.id}`,
          sheetId: sheet.id,
          sheetName: sheet.name,
          rowId: row.id,
          srNo: row.srNo,
          severity: 'warning',
          category: 'missing-serial',
          message: `Row ${row.srNo || '—'} (${row.description}): Used Qty is ${used} but no serial numbers are recorded.`,
        });
      }

      if (effectiveBalance !== null && effectiveBalance > 0 && balanceSerials.length === 0) {
        issues.push({
          id: `missing-bal-serial-${sheet.id}-${row.id}`,
          sheetId: sheet.id,
          sheetName: sheet.name,
          rowId: row.id,
          srNo: row.srNo,
          severity: 'warning',
          category: 'missing-serial',
          message: `Row ${row.srNo || '—'} (${row.description}): Balance Qty is ${effectiveBalance} with no balance serials logged.`,
        });
      }

      for (const s of rowSerials) {
        const key = `${sheet.kind}::${s.serial.toUpperCase()}`;
        const list = serialOccurrences.get(key) ?? [];
        list.push({
          serial: s.serial,
          sheetId: sheet.id,
          sheetName: sheet.name,
          rowId: row.id,
          srNo: row.srNo,
          description: row.description,
          bucket: s.bucket,
          makeModel: s.makeModel,
          componentLabel: s.componentLabel,
        });
        serialOccurrences.set(key, list);
      }
    }

    if (!sheet.leftSignatory.signatureDataUrl.trim() || !sheet.rightSignatory.signatureDataUrl.trim()) {
      const missingRoles: string[] = [];
      if (!sheet.leftSignatory.signatureDataUrl.trim()) {
        missingRoles.push(sheet.leftSignatory.roleTitle || 'Left Signatory');
      }
      if (!sheet.rightSignatory.signatureDataUrl.trim()) {
        missingRoles.push(sheet.rightSignatory.roleTitle || 'Right Signatory');
      }
      issues.push({
        id: `unsigned-${sheet.id}`,
        sheetId: sheet.id,
        sheetName: sheet.name,
        severity: 'warning',
        category: 'unsigned',
        message: `Pending signature for ${missingRoles.join(' & ')}.`,
      });
    }
  }

  for (const [, occurrences] of serialOccurrences) {
    if (occurrences.length > 1) {
      const first = occurrences[0];
      const locations = occurrences.map((o) => `${o.sheetName} (${o.srNo || '—'})`).join(', ');
      issues.push({
        id: `dup-${first.serial}-${occurrences.length}`,
        sheetId: first.sheetId,
        sheetName: first.sheetName,
        rowId: first.rowId,
        srNo: first.srNo,
        severity: 'error',
        category: 'duplicate-serial',
        message: `Duplicate serial "${first.serial}" found ${occurrences.length} times across: ${locations}.`,
      });
    }
  }

  return issues;
}

export function filterRows(
  rows: InventoryRow[],
  query: string,
  filterMode: 'all' | 'used' | 'balance' | 'shaded',
  autoCalcBalance = false
): InventoryRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filterMode === 'used') {
      const u = parseNumericValue(row.usedQty);
      if (u === null || u <= 0) return false;
    } else if (filterMode === 'balance') {
      const b = autoCalcBalance
        ? parseNumericValue(computeBalanceQty(row.totalScope, row.usedQty))
        : parseNumericValue(row.balanceQty);
      if (b === null || b <= 0) return false;
    } else if (filterMode === 'shaded') {
      if (!row.shaded) return false;
    }

    if (!q) return true;

    const haystack = [
      row.srNo,
      row.description,
      row.unit,
      row.usedMakeModel,
      row.usedSerialNumber,
      row.balanceMakeModel,
      row.balanceSerialNumber,
      row.remark,
      ...row.usedSubComponents.flatMap((s) => [s.makeAndModel, s.componentLabel, s.serialNumber]),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function createBlankRow(srNo = ''): InventoryRow {
  return {
    id: makeId('row'),
    srNo,
    description: '',
    unit: 'Nos',
    totalScope: '0',
    usedQty: '0',
    usedMakeModel: '',
    usedSerialNumber: '',
    usedSubComponents: [],
    balanceQty: '0',
    balanceMakeModel: '',
    balanceSerialNumber: '',
    remark: '-',
    shaded: false,
  };
}
