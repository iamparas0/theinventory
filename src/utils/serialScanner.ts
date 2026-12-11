import type { DocumentSheet, InventoryRow } from '../types/sheet';
import {
  computeBalanceQty,
  computeTotalScopeQty,
  isAutoCalcScopeEnabled,
  makeId,
  parseNumericValue,
  resolveRowQuantities,
  splitSerialLines,
} from './sheetLogic';

export type ScanBucket = 'used' | 'balance';

export interface SerialMatchLocation {
  rowId: string;
  srNo: string;
  description: string;
  bucket: ScanBucket;
  subComponentId?: string;
  componentLabel?: string;
  makeModel: string;
  serial: string;
}

export interface SerialAutoSuggestion {
  rowId: string;
  srNo: string;
  description: string;
  bucket: ScanBucket;
  subComponentId?: string;
  componentLabel?: string;
  makeModel: string;
  confidence: 'exact-match' | 'pattern-match' | 'empty-slot' | 'fallback';
  reason: string;
  existingLocation?: SerialMatchLocation;
}

export interface ParsedScanInput {
  serial: string;
  extractedLabel?: string;
  extractedMakeModel?: string;
}

/**
 * Normalizes scanned text (from hardware barcode scanner, QR payload, or manual edit).
 * Supports plain serials ("AT-3825-15-0330") as well as labeled payloads ("HUPS: DD2510574250067").
 */
export function parseScannedPayload(rawInput: string): ParsedScanInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { serial: '' };
  }

  // Try JSON QR payload first if formatted like {"serial":"...","label":"..."}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const serial = String(
        obj.serial ?? obj.serialNumber ?? obj.sn ?? obj.id ?? ''
      ).trim();
      const extractedLabel =
        typeof obj.label === 'string'
          ? obj.label.trim()
          : typeof obj.component === 'string'
            ? obj.component.trim()
            : undefined;
      const extractedMakeModel =
        typeof obj.makeModel === 'string'
          ? obj.makeModel.trim()
          : typeof obj.model === 'string'
            ? obj.model.trim()
            : undefined;
      if (serial) {
        return { serial, extractedLabel, extractedMakeModel };
      }
    } catch {
      // Not valid JSON; treat as plain text
    }
  }

  // Handle "LABEL : SERIAL" or "LABEL: SERIAL"
  const colonMatch = trimmed.match(/^([A-Za-z0-9_\-\s]{2,24})\s*:\s*([^\s].+)$/);
  if (colonMatch) {
    const candidateLabel = colonMatch[1].trim();
    const candidateSerial = colonMatch[2].trim();
    if (
      !/^https?$/i.test(candidateLabel) &&
      candidateSerial.length >= 3
    ) {
      return {
        serial: candidateSerial,
        extractedLabel: candidateLabel.toUpperCase(),
      };
    }
  }

  return { serial: trimmed };
}

export function splitBatchScanInput(rawInput: string): string[] {
  return rawInput
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== '-');
}

/**
 * Finds all existing occurrences of a serial number within a sheet (case-insensitive).
 */
export function findSerialLocationsInSheet(
  sheet: DocumentSheet,
  serial: string
): SerialMatchLocation[] {
  const target = serial.trim().toUpperCase();
  if (!target || target === '-') return [];

  const matches: SerialMatchLocation[] = [];

  for (const row of sheet.rows) {
    for (const s of splitSerialLines(row.usedSerialNumber)) {
      if (s.toUpperCase() === target) {
        matches.push({
          rowId: row.id,
          srNo: row.srNo,
          description: row.description,
          bucket: 'used',
          makeModel: row.usedMakeModel,
          serial: s,
        });
      }
    }

    for (const sub of row.usedSubComponents) {
      for (const s of splitSerialLines(sub.serialNumber)) {
        if (s.toUpperCase() === target) {
          matches.push({
            rowId: row.id,
            srNo: row.srNo,
            description: row.description,
            bucket: 'used',
            subComponentId: sub.id,
            componentLabel: sub.componentLabel,
            makeModel: sub.makeAndModel || row.usedMakeModel,
            serial: s,
          });
        }
      }
    }

    for (const s of splitSerialLines(row.balanceSerialNumber)) {
      if (s.toUpperCase() === target) {
        matches.push({
          rowId: row.id,
          srNo: row.srNo,
          description: row.description,
          bucket: 'balance',
          makeModel: row.balanceMakeModel,
          serial: s,
        });
      }
    }
  }

  return matches;
}

interface HeuristicRule {
  pattern: RegExp;
  rowMatcher: (row: InventoryRow) => boolean;
  subLabelMatcher?: RegExp;
  makeModelHint?: string;
  reason: string;
}

const INFRA_HEURISTIC_RULES: HeuristicRule[] = [
  {
    pattern: /^AT[-_]/i,
    rowMatcher: (r) => /type d router/i.test(r.description) || r.srNo === '3a.i',
    makeModelHint: 'Tejas &\nTJ1400P- 2x2',
    reason: 'Matches Tejas Type D Router serial prefix (AT-)',
  },
  {
    pattern: /^SY-2511/i,
    rowMatcher: (r) => /40\s*km/i.test(r.description) || r.srNo === '4a',
    makeModelHint: 'Syrotech',
    reason: 'Matches Syrotech 10G 40km SFP batch prefix (SY-2511)',
  },
  {
    pattern: /^SY-2512/i,
    rowMatcher: (r) => /10g.*10\s*km/i.test(r.description) || r.srNo === '4c',
    makeModelHint: 'Syrotech',
    reason: 'Matches Syrotech 10G 10km SFP batch prefix (SY-2512)',
  },
  {
    pattern: /^2602/i,
    rowMatcher: (r) => /1g.*10\s*km/i.test(r.description) || r.srNo === '4b',
    makeModelHint: 'Syrotech',
    reason: 'Matches Syrotech 1G 10km SFP serial prefix (2602)',
  },
  {
    pattern: /^VC-BNR/i,
    rowMatcher: (r) => /rack/i.test(r.description) || r.srNo === '7a',
    subLabelMatcher: /^RACK ID$/i,
    makeModelHint: 'Veekay & VCRACK-E24M7',
    reason: 'Matches Veekay GP Rack ID prefix (VC-BNR)',
  },
  {
    pattern: /^VCGT/i,
    rowMatcher: (r) => /rack/i.test(r.description) || r.srNo === '7a',
    subLabelMatcher: /CONTROLLER/i,
    makeModelHint: 'Veekay & VCRACK-E24M7',
    reason: 'Matches Rack Controller serial prefix (vcgt)',
  },
  {
    pattern: /^DD25/i,
    rowMatcher: (r) => /power system/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^HUPS$/i,
    makeModelHint: 'Exicom -ETSL HUPS 500 VA',
    reason: 'Matches Exicom HUPS serial prefix (DD25)',
  },
  {
    pattern: /^G1I/i,
    rowMatcher: (r) => /power system/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^INVERTER$/i,
    makeModelHint: 'Exicom -ETSL HUPS 500 VA',
    reason: 'Matches Exicom Inverter serial prefix (G1I)',
  },
  {
    pattern: /R481800/i,
    rowMatcher: (r) => /power system/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^RECTIFIER/i,
    makeModelHint: 'Exicom -ETSL HUPS 500 VA',
    reason: 'Matches Exicom 48V 1800W Rectifier code (R481800)',
  },
  {
    pattern: /R481000/i,
    rowMatcher: (r) => /power system/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^MPPT/i,
    makeModelHint: 'Exicom -ETSL HUPS 500 VA',
    reason: 'Matches MPPT Module code (R481000)',
  },
  {
    pattern: /^M925/i,
    rowMatcher: (r) => /power system/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^BATTERY$/i,
    makeModelHint: 'EXICOM-ENERGY VT4850',
    reason: 'Matches Exicom LiFePO4 Battery prefix (M925)',
  },
  {
    pattern: /^GS0/i,
    rowMatcher: (r) => /power system|solar/i.test(r.description) || r.srNo.startsWith('11'),
    subLabelMatcher: /^SOLAR_PANEL/i,
    makeModelHint: 'Gautam Solar Pvt.Ltd',
    reason: 'Matches Gautam Solar Panel prefix (GS0)',
  },
];

function findPreferredSubSlot(
  row: InventoryRow,
  labelRegex: RegExp
): InventoryRow['usedSubComponents'][number] | undefined {
  const candidates = row.usedSubComponents.filter((s) =>
    labelRegex.test(s.componentLabel)
  );
  if (candidates.length === 0) return undefined;
  return candidates.find((c) => !c.serialNumber.trim()) ?? candidates[0];
}

/**
 * Predicts the best row, bucket, sub-component slot, and Make & Model for a scanned serial.
 */
export function suggestTargetForSerial(
  sheet: DocumentSheet,
  rawSerial: string,
  extractedLabel?: string
): SerialAutoSuggestion | null {
  if (sheet.rows.length === 0) return null;

  const trimmed = rawSerial.trim();
  if (trimmed) {
    // 1. Exact match in current sheet (Used, Sub-component, or Balance)
    const existing = findSerialLocationsInSheet(sheet, trimmed);
    if (existing.length > 0) {
      const hit = existing[0];
      return {
        rowId: hit.rowId,
        srNo: hit.srNo,
        description: hit.description,
        bucket: hit.bucket,
        subComponentId: hit.subComponentId,
        componentLabel: hit.componentLabel,
        makeModel: hit.makeModel,
        confidence: 'exact-match',
        reason:
          hit.bucket === 'balance'
            ? `Found in Row ${hit.srNo || '—'} Balance Quantity — ready to move to Used or edit`
            : hit.componentLabel
              ? `Already recorded in Row ${hit.srNo || '—'} (${hit.componentLabel})`
              : `Already recorded in Row ${hit.srNo || '—'} Used Serial Number`,
        existingLocation: hit,
      };
    }

    // 2. If QR/barcode carried an explicit component label (e.g., "HUPS : DD25...")
    if (extractedLabel) {
      for (const row of sheet.rows) {
        const emptyTagged = row.usedSubComponents.find(
          (s) =>
            s.componentLabel.toUpperCase() === extractedLabel.toUpperCase() &&
            !s.serialNumber.trim()
        );
        if (emptyTagged) {
          return {
            rowId: row.id,
            srNo: row.srNo,
            description: row.description,
            bucket: 'used',
            subComponentId: emptyTagged.id,
            componentLabel: emptyTagged.componentLabel,
            makeModel: emptyTagged.makeAndModel || row.usedMakeModel,
            confidence: 'pattern-match',
            reason: `Matched empty "${emptyTagged.componentLabel}" sub-component slot in Row ${row.srNo || '—'}`,
          };
        }
      }
    }

    // 3. Hardware prefix / code heuristics
    for (const rule of INFRA_HEURISTIC_RULES) {
      if (!rule.pattern.test(trimmed)) continue;

      // Prefer a matching row with an empty sub-slot or missing serial first
      const matchingRows = sheet.rows.filter(rule.rowMatcher);
      for (const row of matchingRows) {
        if (rule.subLabelMatcher) {
          const emptySub = row.usedSubComponents.find(
            (s) => rule.subLabelMatcher!.test(s.componentLabel) && !s.serialNumber.trim()
          );
          if (emptySub) {
            return {
              rowId: row.id,
              srNo: row.srNo,
              description: row.description,
              bucket: 'used',
              subComponentId: emptySub.id,
              componentLabel: emptySub.componentLabel,
              makeModel: emptySub.makeAndModel || rule.makeModelHint || row.usedMakeModel,
              confidence: 'pattern-match',
              reason: `${rule.reason} → empty ${emptySub.componentLabel} slot`,
            };
          }
        } else {
          const usedSerials = splitSerialLines(row.usedSerialNumber);
          const scope = parseNumericValue(resolveRowQuantities(row, sheet).totalScope) ?? 0;
          if (scope > usedSerials.length || !row.usedSerialNumber.trim()) {
            return {
              rowId: row.id,
              srNo: row.srNo,
              description: row.description,
              bucket: 'used',
              makeModel: row.usedMakeModel || rule.makeModelHint || '',
              confidence: 'pattern-match',
              reason: rule.reason,
            };
          }
        }
      }

      if (matchingRows.length > 0) {
        const fallbackMatch = matchingRows[0];
        const sub = rule.subLabelMatcher
          ? findPreferredSubSlot(fallbackMatch, rule.subLabelMatcher)
          : undefined;
        return {
          rowId: fallbackMatch.id,
          srNo: fallbackMatch.srNo,
          description: fallbackMatch.description,
          bucket: 'used',
          subComponentId: sub?.id,
          componentLabel: sub?.componentLabel,
          makeModel: sub?.makeAndModel || fallbackMatch.usedMakeModel || rule.makeModelHint || '',
          confidence: 'pattern-match',
          reason: rule.reason,
        };
      }
    }
  }

  // 4. First empty sub-component slot or row needing serials
  for (const row of sheet.rows) {
    const emptySub = row.usedSubComponents.find((s) => !s.serialNumber.trim());
    if (emptySub) {
      return {
        rowId: row.id,
        srNo: row.srNo,
        description: row.description,
        bucket: 'used',
        subComponentId: emptySub.id,
        componentLabel: emptySub.componentLabel,
        makeModel: emptySub.makeAndModel || row.usedMakeModel,
        confidence: 'empty-slot',
        reason: `Next empty slot: Row ${row.srNo || '—'} (${emptySub.componentLabel})`,
      };
    }

    const used = parseNumericValue(row.usedQty) ?? 0;
    const usedSerials = splitSerialLines(row.usedSerialNumber);
    if (used > usedSerials.length) {
      return {
        rowId: row.id,
        srNo: row.srNo,
        description: row.description,
        bucket: 'used',
        makeModel: row.usedMakeModel,
        confidence: 'empty-slot',
        reason: `Row ${row.srNo || '—'} has Used Qty ${used} with ${usedSerials.length} serial(s) logged`,
      };
    }
  }

  const first = sheet.rows[0];
  return {
    rowId: first.id,
    srNo: first.srNo,
    description: first.description,
    bucket: 'used',
    makeModel: first.usedMakeModel,
    confidence: 'fallback',
    reason: `Defaulted to Row ${first.srNo || '1'}`,
  };
}

export interface ApplySerialAssignmentOptions {
  rowId: string;
  bucket: ScanBucket;
  serial: string;
  /** When set, edits an existing serial string in place rather than appending a new one */
  replaceOriginalSerial?: string;
  /** Target sub-component ID inside the row, or 'NEW_SUB' to append a new sub-component entry */
  subComponentId?: string;
  newSubLabel?: string;
  makeModel?: string;
  updateMakeModel?: boolean;
  /** Removes serial from Balance Serial Number and increments Used Qty when moving Balance -> Used */
  moveFromBalanceIfPresent?: boolean;
  /** Ensures Used Qty is at least the count of recorded used serials */
  syncUsedQty?: boolean;
}

function replaceOrAppendSerialList(
  existingRaw: string,
  nextSerial: string,
  replaceOriginal?: string
): string {
  const cleanNext = nextSerial.trim();
  if (!cleanNext) return existingRaw;

  const lines = splitSerialLines(existingRaw);
  const nextUpper = cleanNext.toUpperCase();

  if (replaceOriginal && replaceOriginal.trim()) {
    const targetUpper = replaceOriginal.trim().toUpperCase();
    let replaced = false;
    const updated = lines.map((line) => {
      if (!replaced && line.toUpperCase() === targetUpper) {
        replaced = true;
        return cleanNext;
      }
      return line;
    });
    if (replaced) {
      return Array.from(new Set(updated)).join('\n');
    }
  }

  if (lines.some((line) => line.toUpperCase() === nextUpper)) {
    return lines.join('\n');
  }

  return [...lines, cleanNext].join('\n');
}

function removeSerialFromList(existingRaw: string, serialToRemove: string): string {
  const targetUpper = serialToRemove.trim().toUpperCase();
  const remaining = splitSerialLines(existingRaw).filter(
    (s) => s.toUpperCase() !== targetUpper
  );
  return remaining.join('\n');
}

/**
 * Pure, immutable state updater applying a scanned or edited serial number to a sheet.
 */
export function applySerialToSheet(
  sheet: DocumentSheet,
  opts: ApplySerialAssignmentOptions
): { sheet: DocumentSheet; summary: string; movedFromBalance: boolean } {
  const cleanSerial = opts.serial.trim();
  if (!cleanSerial) {
    return { sheet, summary: 'Serial number cannot be empty.', movedFromBalance: false };
  }

  let movedFromBalance = false;
  let targetSr = '';

  const nextRows = sheet.rows.map((row) => {
    if (row.id !== opts.rowId) return row;
    targetSr = row.srNo || row.description || 'Row';

    const updated: InventoryRow = {
      ...row,
      usedSubComponents: row.usedSubComponents.map((s) => ({ ...s })),
    };

    const matchKey = (opts.replaceOriginalSerial || cleanSerial).toUpperCase();
    const existedInBalance = splitSerialLines(updated.balanceSerialNumber).some(
      (s) => s.toUpperCase() === matchKey
    );

    if (opts.bucket === 'used' && opts.moveFromBalanceIfPresent && existedInBalance) {
      updated.balanceSerialNumber = removeSerialFromList(
        updated.balanceSerialNumber,
        opts.replaceOriginalSerial || cleanSerial
      );
      movedFromBalance = true;
    }

    if (opts.bucket === 'balance') {
      updated.balanceSerialNumber = replaceOrAppendSerialList(
        updated.balanceSerialNumber,
        cleanSerial,
        opts.replaceOriginalSerial
      );
      if (opts.updateMakeModel && opts.makeModel !== undefined) {
        updated.balanceMakeModel = opts.makeModel.trim();
      } else if (!updated.balanceMakeModel.trim() || updated.balanceMakeModel.trim() === '-') {
        if (opts.makeModel?.trim()) {
          updated.balanceMakeModel = opts.makeModel.trim();
        }
      }

      if (opts.syncUsedQty) {
        const balCount = splitSerialLines(updated.balanceSerialNumber).length;
        const currBal = parseNumericValue(updated.balanceQty) ?? 0;
        if (balCount > currBal) {
          updated.balanceQty = String(balCount);
        }
      }
      if (isAutoCalcScopeEnabled(sheet)) {
        updated.totalScope = computeTotalScopeQty(updated.usedQty, updated.balanceQty);
      }
      return updated;
    }

    // Bucket: 'used'
    if (opts.subComponentId === 'NEW_SUB') {
      updated.usedSubComponents.push({
        id: makeId('sub'),
        makeAndModel:
          opts.makeModel?.trim() ||
          updated.usedSubComponents[updated.usedSubComponents.length - 1]?.makeAndModel ||
          updated.usedMakeModel ||
          '',
        componentLabel: (opts.newSubLabel || 'COMPONENT').trim().toUpperCase(),
        serialNumber: cleanSerial,
      });
    } else if (opts.subComponentId) {
      const subIdx = updated.usedSubComponents.findIndex(
        (s) => s.id === opts.subComponentId
      );
      if (subIdx >= 0) {
        const targetSub = updated.usedSubComponents[subIdx];
        const nextMake =
          opts.updateMakeModel && opts.makeModel !== undefined
            ? opts.makeModel.trim()
            : targetSub.makeAndModel || opts.makeModel?.trim() || '';
        updated.usedSubComponents[subIdx] = {
          ...targetSub,
          makeAndModel: nextMake,
          serialNumber: targetSub.serialNumber.trim()
            ? opts.replaceOriginalSerial
              ? replaceOrAppendSerialList(
                  targetSub.serialNumber,
                  cleanSerial,
                  opts.replaceOriginalSerial
                )
              : cleanSerial
            : cleanSerial,
        };
      }
    } else {
      updated.usedSerialNumber = replaceOrAppendSerialList(
        updated.usedSerialNumber,
        cleanSerial,
        opts.replaceOriginalSerial
      );
      if (opts.updateMakeModel && opts.makeModel !== undefined) {
        updated.usedMakeModel = opts.makeModel.trim();
      } else if (!updated.usedMakeModel.trim() && opts.makeModel?.trim()) {
        updated.usedMakeModel = opts.makeModel.trim();
      }
    }

    // Update Used Qty / Balance Qty and keep Total Scope = Used + Balance in sync
    const currentUsed = parseNumericValue(updated.usedQty) ?? 0;
    const currentBal = parseNumericValue(updated.balanceQty) ?? 0;
    if (movedFromBalance) {
      updated.usedQty = String(currentUsed + 1);
      updated.balanceQty = String(Math.max(0, currentBal - 1));
    } else if (opts.syncUsedQty) {
      const usedCount =
        updated.usedSubComponents.length > 0
          ? Math.max(currentUsed, 1)
          : splitSerialLines(updated.usedSerialNumber).length;
      if (usedCount > currentUsed) {
        updated.usedQty = String(usedCount);
      }
    }

    if (isAutoCalcScopeEnabled(sheet)) {
      updated.totalScope = computeTotalScopeQty(updated.usedQty, updated.balanceQty);
    } else if (sheet.autoCalcBalance) {
      updated.balanceQty = computeBalanceQty(updated.totalScope, updated.usedQty);
    }

    return updated;
  });

  const actionVerb = opts.replaceOriginalSerial
    ? 'Updated'
    : movedFromBalance
      ? 'Moved Balance → Used & filled'
      : 'Auto-filled';

  return {
    sheet: {
      ...sheet,
      updatedAt: new Date().toISOString(),
      rows: nextRows,
    },
    summary: `${actionVerb} "${cleanSerial}" in Row ${targetSr}.`,
    movedFromBalance,
  };
}
