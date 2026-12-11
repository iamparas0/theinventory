import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyApprovedEditRequest,
  buildEditRequestDiffs,
  getRolePermissions,
  PRIMARY_ADMIN_EMAIL,
  resolveEffectiveRole,
} from './accessControl';
import type { DocumentSheet, EditRequest } from '../types/sheet';
import { DEFAULT_INVENTORY_COLUMNS } from './sheetLogic';

function makeTestSheet(): DocumentSheet {
  return {
    id: 'sheet_test_1',
    name: 'CHANDAI GP',
    kind: 'inventory',
    bannerTitle: 'BHARATNET PHASE- III GP INVENTORY SHEET',
    themeId: 'bharatnet-teal',
    autoCalcScope: true,
    autoCalcBalance: false,
    showWatermark: false,
    watermarkText: '',
    metadata: {
      blockLabel: 'BLOCK - TEONTHER(3962)',
      gpLabel: 'GP - CHANDAI (147431)',
      documentRef: 'BN-P3/147431',
      locationCode: 'MP-REWA-TEONTHER',
    },
    columnLabels: DEFAULT_INVENTORY_COLUMNS,
    rows: [
      {
        id: 'row_sfp',
        srNo: '4a',
        description: 'SFP 10G with 40 km pluggable',
        unit: 'Nos',
        totalScope: '2',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '2',
        balanceMakeModel: 'Syrotech',
        balanceSerialNumber: 'SY-2511PTC13765\nSY-2511PTC13766',
        remark: '-',
      },
    ],
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: 'SACHIN SINGH PARIHAR',
      signatureDataUrl: '',
      date: '',
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: '',
      signatureDataUrl: '',
      date: '',
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeBaseRequest(overrides: Partial<EditRequest> = {}): EditRequest {
  return {
    id: 'req_1',
    workspaceId: 'default',
    siteKey: 'chandai-147431',
    siteLabel: 'CHANDAI (147431)',
    sheetId: 'sheet_test_1',
    sheetName: 'CHANDAI GP',
    requestType: 'row-edit',
    rowId: 'row_sfp',
    srNo: '4a',
    itemDescription: 'SFP 10G with 40 km pluggable',
    proposedPatch: {},
    previousSnapshot: {},
    reason: 'Field team verified quantity update',
    status: 'pending',
    requestedByUid: 'user_123',
    requestedByEmail: 'engineer@example.com',
    requestedByName: 'Field Engineer',
    reviewedByUid: '',
    reviewedByEmail: '',
    reviewNote: '',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

test('resolveEffectiveRole always grants admin to primary admin email', () => {
  assert.equal(resolveEffectiveRole(PRIMARY_ADMIN_EMAIL, 'user'), 'admin');
  assert.equal(resolveEffectiveRole('PEARSPARAS@GMAIL.COM', null), 'admin');
  assert.equal(resolveEffectiveRole('member@team.org', 'user'), 'user');
  assert.equal(resolveEffectiveRole('member@team.org', 'admin'), 'admin');
  assert.equal(resolveEffectiveRole('member@team.org', undefined), 'user');
});

test('getRolePermissions restricts direct mutations for team users while allowing edit requests', () => {
  const adminPerms = getRolePermissions('admin');
  assert.equal(adminPerms.isAdmin, true);
  assert.equal(adminPerms.canEditSheets, true);
  assert.equal(adminPerms.canApproveEditRequests, true);

  const userPerms = getRolePermissions('user');
  assert.equal(userPerms.isAdmin, false);
  assert.equal(userPerms.canEditSheets, false);
  assert.equal(userPerms.canCreateOrDeleteSites, false);
  assert.equal(userPerms.canSignDocuments, false);
  assert.equal(userPerms.canScanDirectly, false);
  assert.equal(userPerms.canApproveEditRequests, false);
  assert.equal(userPerms.canRaiseEditRequest, true);
});

test('applyApprovedEditRequest updates row quantities and recomputes Total Scope = Used + Balance', () => {
  const sheet = makeTestSheet();
  const req = makeBaseRequest({
    requestType: 'row-edit',
    proposedPatch: {
      usedQty: '3',
      balanceQty: '2',
      remark: 'Verified',
    },
    previousSnapshot: {
      usedQty: '0',
      balanceQty: '2',
      remark: '-',
    },
  });

  const diffs = buildEditRequestDiffs(req);
  assert.equal(diffs.length, 2);
  assert.deepEqual(diffs.map((d) => d.key), ['usedQty', 'remark']);

  const result = applyApprovedEditRequest(sheet, req, '2026-02-01T10:00:00.000Z');
  const updatedRow = result.updatedSheet.rows[0];
  assert.equal(updatedRow.usedQty, '3');
  assert.equal(updatedRow.balanceQty, '2');
  assert.equal(updatedRow.totalScope, '5');
  assert.equal(updatedRow.remark, 'Verified');
  assert.equal(result.logCategory, 'cell-edited');
});

test('applyApprovedEditRequest handles serial-scan move from Balance to Used', () => {
  const sheet = makeTestSheet();
  const req = makeBaseRequest({
    requestType: 'serial-scan',
    proposedPatch: {
      usedSerialNumber: 'SY-2511PTC13765',
      usedMakeModel: 'Syrotech',
      moveFromBalanceIfPresent: 'true',
    },
    previousSnapshot: {
      usedSerialNumber: '',
    },
  });

  const result = applyApprovedEditRequest(sheet, req, '2026-02-01T11:00:00.000Z');
  const updatedRow = result.updatedSheet.rows[0];
  assert.equal(updatedRow.usedQty, '1');
  assert.equal(updatedRow.balanceQty, '1');
  assert.equal(updatedRow.totalScope, '2');
  assert.equal(updatedRow.usedSerialNumber, 'SY-2511PTC13765');
  assert.equal(updatedRow.balanceSerialNumber, 'SY-2511PTC13766');
  assert.equal(result.logCategory, 'serial-scanned');
});

test('applyApprovedEditRequest handles add-row and computes Total Scope', () => {
  const sheet = makeTestSheet();
  const req = makeBaseRequest({
    requestType: 'add-row',
    rowId: '',
    srNo: '12a',
    itemDescription: 'Battery Bank Stand',
    proposedPatch: {
      srNo: '12a',
      description: 'Battery Bank Stand',
      unit: 'Nos',
      usedQty: '1',
      balanceQty: '1',
      remark: 'Installed',
    },
  });

  const result = applyApprovedEditRequest(sheet, req);
  assert.equal(result.updatedSheet.rows.length, 2);
  assert.equal(result.updatedSheet.rows[1].totalScope, '2');
});
