import type {
  DocumentSheet,
  EditRequest,
  EditRequestPatch,
  EditRequestType,
  InventoryRow,
  SiteChangeCategory,
  UserProfile,
  UserRole,
} from '../types/sheet';
import {
  computeTotalScopeQty,
  isAutoCalcScopeEnabled,
  makeId,
} from './sheetLogic';
import { applySerialToSheet } from './serialScanner';

export const PRIMARY_ADMIN_EMAIL = 'pearsparas@gmail.com';

export interface RolePermissions {
  role: UserRole;
  isAdmin: boolean;
  canEditSheets: boolean;
  canCreateOrDeleteSites: boolean;
  canSignDocuments: boolean;
  canImportOrCreateSheets: boolean;
  canScanDirectly: boolean;
  canManageRoles: boolean;
  canApproveEditRequests: boolean;
  canRaiseEditRequest: boolean;
}

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function resolveEffectiveRole(
  email?: string | null,
  storedRole?: UserRole | null
): UserRole {
  if (isPrimaryAdminEmail(email)) return 'admin';
  return storedRole === 'admin' ? 'admin' : 'user';
}

export function getRolePermissions(role: UserRole): RolePermissions {
  const isAdmin = role === 'admin';
  return {
    role,
    isAdmin,
    canEditSheets: isAdmin,
    canCreateOrDeleteSites: isAdmin,
    canSignDocuments: isAdmin,
    canImportOrCreateSheets: isAdmin,
    canScanDirectly: isAdmin,
    canManageRoles: isAdmin,
    canApproveEditRequests: isAdmin,
    canRaiseEditRequest: true,
  };
}

export interface EditDiffField {
  key: string;
  label: string;
  before: string;
  after: string;
}

const PATCH_FIELD_LABELS: Array<{ key: keyof EditRequestPatch; label: string }> = [
  { key: 'srNo', label: 'Sr. No.' },
  { key: 'description', label: 'Item Description' },
  { key: 'unit', label: 'Unit' },
  { key: 'usedQty', label: 'Used Qty' },
  { key: 'balanceQty', label: 'Balance Qty' },
  { key: 'usedMakeModel', label: 'Used Make & Model' },
  { key: 'usedSerialNumber', label: 'Used Serial Number' },
  { key: 'balanceMakeModel', label: 'Balance Make & Model' },
  { key: 'balanceSerialNumber', label: 'Balance Serial Number' },
  { key: 'subComponentLabel', label: 'Sub-Component' },
  { key: 'subComponentSerial', label: 'Sub-Component Serial' },
  { key: 'remark', label: 'Remark' },
  { key: 'noteText', label: 'Site Inspection Note' },
  { key: 'blockLabel', label: 'Block Label' },
  { key: 'gpLabel', label: 'GP Label' },
  { key: 'documentRef', label: 'Document Ref' },
];

export function buildEditRequestDiffs(
  request: Pick<EditRequest, 'proposedPatch' | 'previousSnapshot'>
): EditDiffField[] {
  const diffs: EditDiffField[] = [];
  for (const { key, label } of PATCH_FIELD_LABELS) {
    const nextVal = request.proposedPatch?.[key];
    if (nextVal === undefined) continue;
    const prevVal = request.previousSnapshot?.[key] ?? '';
    if (String(nextVal) !== String(prevVal) || key === 'noteText' || key === 'subComponentSerial') {
      diffs.push({
        key,
        label,
        before: String(prevVal || '—'),
        after: String(nextVal || '—'),
      });
    }
  }
  return diffs;
}

export function sanitizePatchObject(patch: EditRequestPatch): EditRequestPatch {
  const out: EditRequestPatch = {};
  for (const [k, v] of Object.entries(patch)) {
    if (typeof v === 'string') {
      (out as Record<string, string>)[k] = v.slice(0, 500);
    }
  }
  return out;
}

export function formatRequestTypeLabel(type: EditRequestType): string {
  switch (type) {
    case 'row-edit':
      return 'Row Edit';
    case 'add-row':
      return 'Add Row';
    case 'serial-scan':
      return 'Serial Scan';
    case 'site-note':
      return 'Site Note';
    case 'sheet-meta':
      return 'Sheet Metadata';
  }
}

export interface AppliedEditResult {
  updatedSheet: DocumentSheet;
  logCategory: SiteChangeCategory;
  logSummary: string;
  logDetail: string;
}

/**
 * Pure, immutable applicator that applies an Admin-approved EditRequest to the target sheet,
 * preserving Total Scope = Used Qty + Balance Qty whenever Auto Scope is enabled.
 */
export function applyApprovedEditRequest(
  sheet: DocumentSheet,
  request: EditRequest,
  nowIso = new Date().toISOString()
): AppliedEditResult {
  const requesterTag = request.requestedByName || request.requestedByEmail;

  if (request.requestType === 'site-note') {
    return {
      updatedSheet: {
        ...sheet,
        updatedAt: nowIso,
      },
      logCategory: 'note',
      logSummary: request.proposedPatch.noteText?.trim() || request.reason,
      logDetail: `Approved request from ${requesterTag} · ${request.siteLabel}`,
    };
  }

  if (request.requestType === 'sheet-meta') {
    const nextSheet: DocumentSheet = {
      ...sheet,
      updatedAt: nowIso,
      metadata: {
        ...sheet.metadata,
        blockLabel: request.proposedPatch.blockLabel ?? sheet.metadata.blockLabel,
        gpLabel: request.proposedPatch.gpLabel ?? sheet.metadata.gpLabel,
        documentRef: request.proposedPatch.documentRef ?? sheet.metadata.documentRef,
      },
    };
    return {
      updatedSheet: nextSheet,
      logCategory: 'sheet-updated',
      logSummary: `Approved metadata update on "${sheet.name}"`,
      logDetail: `Requested by ${requesterTag}: ${request.reason}`,
    };
  }

  if (request.requestType === 'add-row') {
    const p = request.proposedPatch;
    const usedQty = p.usedQty ?? '0';
    const balanceQty = p.balanceQty ?? '0';
    const autoScope = isAutoCalcScopeEnabled(sheet);
    const newRow: InventoryRow = {
      id: makeId('row'),
      srNo: p.srNo ?? String(sheet.rows.length + 1),
      description: p.description ?? 'New Equipment Item',
      unit: p.unit ?? 'Nos',
      totalScope: autoScope ? computeTotalScopeQty(usedQty, balanceQty) : (computeTotalScopeQty(usedQty, balanceQty) || '0'),
      usedQty,
      usedMakeModel: p.usedMakeModel ?? '',
      usedSerialNumber: p.usedSerialNumber ?? '',
      usedSubComponents: [],
      balanceQty,
      balanceMakeModel: p.balanceMakeModel ?? '',
      balanceSerialNumber: p.balanceSerialNumber ?? '',
      remark: p.remark ?? '-',
      shaded: false,
    };

    return {
      updatedSheet: {
        ...sheet,
        updatedAt: nowIso,
        rows: [...sheet.rows, newRow],
      },
      logCategory: 'cell-edited',
      logSummary: `Approved new row ${newRow.srNo || '—'} (${newRow.description.slice(0, 40)})`,
      logDetail: `Requested by ${requesterTag}: ${request.reason}`,
    };
  }

  if (request.requestType === 'serial-scan') {
    const serial = (
      request.proposedPatch.subComponentSerial ||
      request.proposedPatch.usedSerialNumber ||
      request.proposedPatch.balanceSerialNumber ||
      ''
    ).trim();
    const bucket: 'used' | 'balance' =
      request.proposedPatch.balanceSerialNumber &&
      !request.proposedPatch.usedSerialNumber &&
      !request.proposedPatch.subComponentSerial
        ? 'balance'
        : 'used';

    const applied = applySerialToSheet(sheet, {
      rowId: request.rowId,
      bucket,
      serial,
      subComponentId: request.proposedPatch.subComponentId || undefined,
      newSubLabel: request.proposedPatch.subComponentLabel || undefined,
      makeModel:
        bucket === 'used'
          ? request.proposedPatch.usedMakeModel
          : request.proposedPatch.balanceMakeModel,
      updateMakeModel: Boolean(
        request.proposedPatch.usedMakeModel || request.proposedPatch.balanceMakeModel
      ),
      moveFromBalanceIfPresent:
        request.proposedPatch.moveFromBalanceIfPresent !== 'false',
      syncUsedQty: true,
    });

    return {
      updatedSheet: {
        ...applied.sheet,
        updatedAt: nowIso,
      },
      logCategory: 'serial-scanned',
      logSummary: `Approved serial scan: ${applied.summary}`,
      logDetail: `Requested by ${requesterTag}: ${request.reason}`,
    };
  }

  // Default: 'row-edit'
  const p = request.proposedPatch;
  const autoScope = isAutoCalcScopeEnabled(sheet);
  const nextRows = sheet.rows.map((row) => {
    if (row.id !== request.rowId) return row;

    const nextSubComponents =
      p.subComponentId && p.subComponentSerial !== undefined
        ? row.usedSubComponents.map((sub) =>
            sub.id === p.subComponentId
              ? {
                  ...sub,
                  serialNumber: p.subComponentSerial!,
                }
              : sub
          )
        : row.usedSubComponents;

    const merged: InventoryRow = {
      ...row,
      srNo: p.srNo ?? row.srNo,
      description: p.description ?? row.description,
      unit: p.unit ?? row.unit,
      usedQty: p.usedQty ?? row.usedQty,
      usedMakeModel: p.usedMakeModel ?? row.usedMakeModel,
      usedSerialNumber: p.usedSerialNumber ?? row.usedSerialNumber,
      usedSubComponents: nextSubComponents,
      balanceQty: p.balanceQty ?? row.balanceQty,
      balanceMakeModel: p.balanceMakeModel ?? row.balanceMakeModel,
      balanceSerialNumber: p.balanceSerialNumber ?? row.balanceSerialNumber,
      remark: p.remark ?? row.remark,
    };

    if (autoScope) {
      merged.totalScope = computeTotalScopeQty(merged.usedQty, merged.balanceQty);
    }

    return merged;
  });

  const targetRow = sheet.rows.find((r) => r.id === request.rowId);
  const rowLabel = targetRow?.srNo || request.srNo || '—';

  return {
    updatedSheet: {
      ...sheet,
      updatedAt: nowIso,
      rows: nextRows,
    },
    logCategory: 'cell-edited',
    logSummary: `Approved edit on Row ${rowLabel} (${request.itemDescription.slice(0, 45) || sheet.name})`,
    logDetail: `Requested by ${requesterTag}: ${request.reason}`,
  };
}

export function sortUsersAdminFirst(users: UserProfile[]): UserProfile[] {
  return [...users].sort((a, b) => {
    if (isPrimaryAdminEmail(a.email)) return -1;
    if (isPrimaryAdminEmail(b.email)) return 1;
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    return a.email.localeCompare(b.email);
  });
}
