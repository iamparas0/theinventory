import type {
  AuditIssue,
  DocumentSheet,
  SiteChangeCategory,
  SiteChangeLogEntry,
  WorkbookState,
} from '../types/sheet';
import {
  computeSheetMetrics,
  extractRowSerials,
  makeId,
  resolveRowQuantities,
} from './sheetLogic';

export type SiteStatus =
  | 'Completed'
  | 'In Progress'
  | 'Pending Sign-off'
  | 'Attention Needed';

export interface SiteEquipmentRowSummary {
  sheetId: string;
  sheetName: string;
  sheetKind: 'inventory' | 'certificate';
  rowId: string;
  srNo: string;
  description: string;
  unit: string;
  totalScope: string;
  usedQty: string;
  balanceQty: string;
  makeModel: string;
  serials: string[];
  remark: string;
}

export interface SiteOrganizationSummary {
  siteKey: string;
  displayName: string;
  gpLabel: string;
  gpCode: string;
  blockLabel: string;
  locationCode: string;
  sheets: DocumentSheet[];
  inventoryCount: number;
  certificateCount: number;
  totalScopeSum: number;
  usedQtySum: number;
  balanceQtySum: number;
  completionPercent: number;
  serialCount: number;
  signedCount: number;
  totalSignSlots: number;
  issueCount: number;
  status: SiteStatus;
  lastUpdatedAt: string;
  equipmentRows: SiteEquipmentRowSummary[];
  changeHistory: SiteChangeLogEntry[];
}

export function extractGpParts(gpLabel: string, fallbackName: string): {
  siteKey: string;
  displayName: string;
  gpCode: string;
} {
  const raw = (gpLabel || fallbackName || 'Unnamed Site').trim();
  const codeMatch = raw.match(/\((\d{3,}|[A-Z0-9\-]+)\)\s*$/);
  const gpCode = codeMatch ? codeMatch[1] : '';
  const cleanedName = raw
    .replace(/^GP\s*[-:]\s*/i, '')
    .replace(/\([^)]*\)\s*$/, '')
    .trim();
  const displayName = cleanedName || raw;
  const slugSource = `${displayName}_${gpCode}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return {
    siteKey: slugSource || 'unnamed-site',
    displayName: gpCode ? `${displayName} (${gpCode})` : displayName,
    gpCode,
  };
}

export function deriveSiteKey(sheet: DocumentSheet): string {
  return extractGpParts(sheet.metadata.gpLabel, sheet.name).siteKey;
}

export function organizeSitesFromWorkbook(
  workbook: WorkbookState,
  issues: AuditIssue[]
): SiteOrganizationSummary[] {
  const siteMap = new Map<
    string,
    {
      siteKey: string;
      displayName: string;
      gpLabel: string;
      gpCode: string;
      blockLabel: string;
      locationCode: string;
      sheets: DocumentSheet[];
    }
  >();

  for (const sheet of workbook.sheets) {
    const parts = extractGpParts(sheet.metadata.gpLabel, sheet.name);
    const existing = siteMap.get(parts.siteKey);
    if (existing) {
      existing.sheets.push(sheet);
      if (!existing.blockLabel && sheet.metadata.blockLabel) {
        existing.blockLabel = sheet.metadata.blockLabel;
      }
      if (!existing.locationCode && sheet.metadata.locationCode) {
        existing.locationCode = sheet.metadata.locationCode;
      }
    } else {
      siteMap.set(parts.siteKey, {
        siteKey: parts.siteKey,
        displayName: parts.displayName,
        gpLabel: sheet.metadata.gpLabel || sheet.name,
        gpCode: parts.gpCode,
        blockLabel: sheet.metadata.blockLabel || 'Unassigned Block',
        locationCode: sheet.metadata.locationCode || '',
        sheets: [sheet],
      });
    }
  }

  const changeLogs = workbook.changeLogs ?? [];
  const results: SiteOrganizationSummary[] = [];

  for (const group of siteMap.values()) {
    const sheetIds = new Set(group.sheets.map((s) => s.id));
    const inventorySheets = group.sheets.filter((s) => s.kind === 'inventory');
    const certificateSheets = group.sheets.filter((s) => s.kind === 'certificate');

    // Primary metrics use inventory sheets when present (so certificates don't double-count BoQ totals)
    const metricSheets = inventorySheets.length > 0 ? inventorySheets : group.sheets;

    let totalScopeSum = 0;
    let usedQtySum = 0;
    let balanceQtySum = 0;
    const uniqueSerials = new Set<string>();

    for (const sheet of metricSheets) {
      const m = computeSheetMetrics(sheet);
      totalScopeSum += m.totalScopeSum;
      usedQtySum += m.usedQtySum;
      balanceQtySum += m.balanceQtySum;
      for (const row of sheet.rows) {
        for (const s of extractRowSerials(row)) {
          uniqueSerials.add(s.serial.toUpperCase());
        }
      }
    }

    let signedCount = 0;
    let totalSignSlots = 0;
    let lastUpdatedAt = '';
    const equipmentRows: SiteEquipmentRowSummary[] = [];

    for (const sheet of group.sheets) {
      const m = computeSheetMetrics(sheet);
      signedCount += m.signedCount;
      totalSignSlots += 2;
      if (!lastUpdatedAt || sheet.updatedAt > lastUpdatedAt) {
        lastUpdatedAt = sheet.updatedAt;
      }

      for (const row of sheet.rows) {
        const eff = resolveRowQuantities(row, sheet);
        const serials = extractRowSerials(row).map((s) =>
          s.componentLabel ? `${s.componentLabel}: ${s.serial}` : s.serial
        );
        const makeModel =
          row.usedMakeModel.trim() ||
          row.usedSubComponents.map((s) => s.makeAndModel).filter(Boolean)[0] ||
          row.balanceMakeModel.trim() ||
          '—';
        equipmentRows.push({
          sheetId: sheet.id,
          sheetName: sheet.name,
          sheetKind: sheet.kind,
          rowId: row.id,
          srNo: row.srNo,
          description: row.description,
          unit: row.unit,
          totalScope: eff.totalScope,
          usedQty: eff.usedQty,
          balanceQty: eff.balanceQty,
          makeModel,
          serials,
          remark: row.remark,
        });
      }
    }

    const siteIssues = issues.filter((i) => sheetIds.has(i.sheetId));
    const hasErrors = siteIssues.some((i) => i.severity === 'error');
    const completionPercent =
      totalScopeSum > 0 ? Math.min(100, Math.round((usedQtySum / totalScopeSum) * 100)) : 0;

    let status: SiteStatus = 'In Progress';
    if (hasErrors) {
      status = 'Attention Needed';
    } else if (completionPercent === 100 && signedCount === totalSignSlots) {
      status = 'Completed';
    } else if (completionPercent === 100 && signedCount < totalSignSlots) {
      status = 'Pending Sign-off';
    }

    const siteHistory = changeLogs
      .filter((log) => log.siteKey === group.siteKey || (log.sheetId && sheetIds.has(log.sheetId)))
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));

    if (siteHistory.length > 0 && siteHistory[0].timestamp > lastUpdatedAt) {
      lastUpdatedAt = siteHistory[0].timestamp;
    }

    results.push({
      siteKey: group.siteKey,
      displayName: group.displayName,
      gpLabel: group.gpLabel,
      gpCode: group.gpCode,
      blockLabel: group.blockLabel,
      locationCode: group.locationCode,
      sheets: group.sheets,
      inventoryCount: inventorySheets.length,
      certificateCount: certificateSheets.length,
      totalScopeSum,
      usedQtySum,
      balanceQtySum,
      completionPercent,
      serialCount: uniqueSerials.size,
      signedCount,
      totalSignSlots,
      issueCount: siteIssues.length,
      status,
      lastUpdatedAt: lastUpdatedAt || new Date().toISOString(),
      equipmentRows,
      changeHistory: siteHistory,
    });
  }

  return results;
}

export function createSiteChangeLog(params: {
  sheet?: DocumentSheet;
  siteKey?: string;
  siteLabel?: string;
  category: SiteChangeCategory;
  summary: string;
  detail?: string;
  timestamp?: string;
}): SiteChangeLogEntry {
  const siteKey =
    params.siteKey ?? (params.sheet ? deriveSiteKey(params.sheet) : 'general');
  const siteLabel =
    params.siteLabel ??
    (params.sheet
      ? extractGpParts(params.sheet.metadata.gpLabel, params.sheet.name).displayName
      : 'Site');

  return {
    id: makeId('chg'),
    siteKey,
    siteLabel,
    sheetId: params.sheet?.id,
    sheetName: params.sheet?.name,
    category: params.category,
    summary: params.summary,
    detail: params.detail,
    timestamp: params.timestamp ?? new Date().toISOString(),
  };
}

/**
 * Computes concise, human-readable change history entries when a sheet is modified.
 */
export function diffSheetChanges(
  prev: DocumentSheet,
  next: DocumentSheet,
  explicitCategory?: SiteChangeCategory
): SiteChangeLogEntry[] {
  const entries: SiteChangeLogEntry[] = [];
  const baseDetail = `${next.name}${next.metadata.documentRef ? ` · ${next.metadata.documentRef}` : ''}`;

  const pushEntry = (category: SiteChangeCategory, summary: string) => {
    entries.push(
      createSiteChangeLog({
        sheet: next,
        category: explicitCategory ?? category,
        summary,
        detail: baseDetail,
        timestamp: next.updatedAt || new Date().toISOString(),
      })
    );
  };

  if (prev.bannerTitle !== next.bannerTitle) {
    pushEntry('sheet-updated', `Updated banner title to "${next.bannerTitle}"`);
  }
  if (prev.metadata.gpLabel !== next.metadata.gpLabel) {
    pushEntry(
      'sheet-updated',
      `Updated GP site label: ${prev.metadata.gpLabel || '—'} → ${next.metadata.gpLabel || '—'}`
    );
  }
  if (prev.metadata.blockLabel !== next.metadata.blockLabel) {
    pushEntry(
      'sheet-updated',
      `Updated Block: ${prev.metadata.blockLabel || '—'} → ${next.metadata.blockLabel || '—'}`
    );
  }
  if (prev.metadata.documentRef !== next.metadata.documentRef) {
    pushEntry(
      'sheet-updated',
      `Updated document ref: ${prev.metadata.documentRef || '—'} → ${next.metadata.documentRef || '—'}`
    );
  }
  if (prev.themeId !== next.themeId) {
    pushEntry('sheet-updated', `Changed sheet theme to ${next.themeId}`);
  }
  if (prev.kind !== next.kind) {
    pushEntry('sheet-updated', `Changed document type to ${next.kind}`);
  }

  // Signatory changes
  const checkSignatory = (
    oldSig: DocumentSheet['leftSignatory'],
    newSig: DocumentSheet['leftSignatory']
  ) => {
    const role = newSig.roleTitle || oldSig.roleTitle || 'Representative';
    if (oldSig.name !== newSig.name) {
      pushEntry('signature-updated', `Updated ${role} name to "${newSig.name || '—'}"`);
    }
    if (oldSig.signatureDataUrl !== newSig.signatureDataUrl) {
      pushEntry(
        'signature-updated',
        newSig.signatureDataUrl
          ? `Signed by ${role}${newSig.name ? ` (${newSig.name})` : ''}`
          : `Cleared signature for ${role}`
      );
    }
    if (oldSig.date !== newSig.date) {
      pushEntry('signature-updated', `Updated ${role} sign-off date to ${newSig.date || '—'}`);
    }
  };
  checkSignatory(prev.leftSignatory, next.leftSignatory);
  checkSignatory(prev.rightSignatory, next.rightSignatory);

  // Row additions & deletions
  const prevRowMap = new Map(prev.rows.map((r) => [r.id, r]));
  const nextRowMap = new Map(next.rows.map((r) => [r.id, r]));

  for (const row of next.rows) {
    if (!prevRowMap.has(row.id)) {
      pushEntry(
        'cell-edited',
        `Added row ${row.srNo || '—'}${row.description ? ` (${row.description.slice(0, 40)})` : ''}`
      );
    }
  }
  for (const row of prev.rows) {
    if (!nextRowMap.has(row.id)) {
      pushEntry(
        'cell-edited',
        `Removed row ${row.srNo || '—'}${row.description ? ` (${row.description.slice(0, 40)})` : ''}`
      );
    }
  }

  // Row field diffs
  for (const nextRow of next.rows) {
    const prevRow = prevRowMap.get(nextRow.id);
    if (!prevRow) continue;
    const rowLabel = `Row ${nextRow.srNo || prevRow.srNo || '—'}`;

    if (prevRow.totalScope !== nextRow.totalScope) {
      pushEntry(
        'cell-edited',
        `${rowLabel} Total Scope changed: ${prevRow.totalScope || '0'} → ${nextRow.totalScope || '0'}`
      );
    }
    if (prevRow.usedQty !== nextRow.usedQty) {
      pushEntry(
        'cell-edited',
        `${rowLabel} Used Qty changed: ${prevRow.usedQty || '0'} → ${nextRow.usedQty || '0'}`
      );
    }
    if (prevRow.balanceQty !== nextRow.balanceQty) {
      pushEntry(
        'cell-edited',
        `${rowLabel} Balance Qty changed: ${prevRow.balanceQty || '0'} → ${nextRow.balanceQty || '0'}`
      );
    }
    if (prevRow.usedSerialNumber !== nextRow.usedSerialNumber) {
      pushEntry(
        explicitCategory ?? 'cell-edited',
        `${rowLabel} Used Serial(s) updated: "${nextRow.usedSerialNumber.replace(/\n+/g, ', ') || 'cleared'}"`
      );
    }
    if (prevRow.balanceSerialNumber !== nextRow.balanceSerialNumber) {
      pushEntry(
        explicitCategory ?? 'cell-edited',
        `${rowLabel} Balance Serial(s) updated: "${nextRow.balanceSerialNumber.replace(/\n+/g, ', ') || 'cleared'}"`
      );
    }
    if (prevRow.usedMakeModel !== nextRow.usedMakeModel) {
      pushEntry(
        'cell-edited',
        `${rowLabel} Make & Model changed to "${nextRow.usedMakeModel.replace(/\n+/g, ' ') || '—'}"`
      );
    }
    if (prevRow.description !== nextRow.description) {
      pushEntry('cell-edited', `${rowLabel} description edited`);
    }
    if (prevRow.remark !== nextRow.remark) {
      pushEntry('cell-edited', `${rowLabel} remark updated to "${nextRow.remark || '—'}"`);
    }

    // Sub-components diff
    const prevSubMap = new Map(prevRow.usedSubComponents.map((s) => [s.id, s]));
    const nextSubMap = new Map(nextRow.usedSubComponents.map((s) => [s.id, s]));

    for (const sub of nextRow.usedSubComponents) {
      const oldSub = prevSubMap.get(sub.id);
      if (!oldSub) {
        pushEntry(
          explicitCategory ?? 'cell-edited',
          `${rowLabel} added sub-component ${sub.componentLabel}${sub.serialNumber ? ` (${sub.serialNumber})` : ''}`
        );
      } else if (oldSub.serialNumber !== sub.serialNumber) {
        pushEntry(
          explicitCategory ?? 'cell-edited',
          `${rowLabel} ${sub.componentLabel} serial updated: ${oldSub.serialNumber || 'EMPTY'} → ${sub.serialNumber || 'EMPTY'}`
        );
      } else if (oldSub.makeAndModel !== sub.makeAndModel) {
        pushEntry(
          'cell-edited',
          `${rowLabel} ${sub.componentLabel} make/model updated to "${sub.makeAndModel}"`
        );
      }
    }
    for (const oldSub of prevRow.usedSubComponents) {
      if (!nextSubMap.has(oldSub.id)) {
        pushEntry('cell-edited', `${rowLabel} removed sub-component ${oldSub.componentLabel}`);
      }
    }
  }

  return entries;
}
