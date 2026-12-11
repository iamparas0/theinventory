import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorkbook } from '../data/seedWorkbook';
import { auditWorkbook } from './sheetLogic';
import {
  diffSheetChanges,
  extractGpParts,
  organizeSitesFromWorkbook,
} from './siteOrganization';

test('extractGpParts parses GP name, code, and normalized siteKey', () => {
  const chandai = extractGpParts('GP - CHANDAI (147431)', 'Chandai');
  assert.equal(chandai.gpCode, '147431');
  assert.equal(chandai.displayName, 'CHANDAI (147431)');
  assert.equal(chandai.siteKey, 'chandai-147431');
});

test('organizeSitesFromWorkbook groups inventory sheets and certificates by site with accurate metrics', () => {
  const wb = createInitialWorkbook();
  const issues = auditWorkbook(wb.sheets);
  assert.equal(issues.filter((i) => i.severity === 'error').length, 0);

  const sites = organizeSitesFromWorkbook(wb, issues);
  assert.equal(sites.length, 3);

  const chandai = sites.find((s) => s.gpCode === '147431');
  assert.ok(chandai);
  assert.equal(chandai.inventoryCount, 1);
  assert.equal(chandai.certificateCount, 1);
  assert.equal(chandai.totalScopeSum, 12);
  assert.equal(chandai.usedQtySum, 6);
  assert.equal(chandai.balanceQtySum, 6);
  assert.equal(chandai.status, 'In Progress');
  assert.equal(chandai.equipmentRows.length, 16);
  assert.ok(chandai.changeHistory.length >= 4);

  const rampur = sites.find((s) => s.gpCode === '147432');
  assert.ok(rampur);
  assert.equal(rampur.status, 'Completed');
  assert.equal(rampur.completionPercent, 100);
  assert.equal(rampur.signedCount, 4);

  const sohagi = sites.find((s) => s.gpCode === '147433');
  assert.ok(sohagi);
  assert.equal(sohagi.status, 'In Progress');
  assert.equal(sohagi.blockLabel, 'BLOCK - JAWA(3965)');
});

test('diffSheetChanges records clear change history entries for cell edits, serial scans, and signatures', () => {
  const wb = createInitialWorkbook();
  const prev = wb.sheets[0];
  const next = {
    ...prev,
    updatedAt: '2026-12-10T08:00:00.000Z',
    rows: prev.rows.map((r) =>
      r.srNo === '4a'
        ? { ...r, usedQty: '1', balanceQty: '3', totalScope: '4', usedSerialNumber: 'SY-2511PTC13765' }
        : r
    ),
    rightSignatory: {
      ...prev.rightSignatory,
      name: 'ANIL KUMAR',
    },
  };

  const changes = diffSheetChanges(prev, next, 'serial-scanned');
  assert.ok(changes.some((c) => c.summary.includes('Row 4a Used Qty changed: 0 → 1')));
  assert.ok(changes.some((c) => c.summary.includes('Row 4a Balance Qty changed: 2 → 3')));
  assert.ok(changes.some((c) => c.summary.includes('Row 4a Total Scope changed: 2 → 4')));
  assert.ok(changes.some((c) => c.summary.includes('Row 4a Used Serial(s) updated')));
  assert.ok(changes.some((c) => c.summary.includes('Updated IE REPRESENTATIVE name')));
});
