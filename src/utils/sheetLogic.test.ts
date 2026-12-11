import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditWorkbook,
  buildSerialIndex,
  computeBalanceQty,
  computeSheetMetrics,
  computeTotalScopeQty,
  filterRows,
  resolveRowQuantities,
  splitSerialLines,
} from './sheetLogic';
import { createBharatNetChandaiSheet, createSiteAcceptanceCertificateSheet } from '../data/seedWorkbook';

test('computeTotalScopeQty adds used and balance quantities accurately', () => {
  assert.equal(computeTotalScopeQty('1', '0'), '1');
  assert.equal(computeTotalScopeQty('0', '2'), '2');
  assert.equal(computeTotalScopeQty('3', '5'), '8');
  assert.equal(computeTotalScopeQty('', ''), '');
  assert.equal(computeTotalScopeQty('2', '-'), '2');
  assert.equal(computeTotalScopeQty('-', '4'), '4');
});

test('computeBalanceQty subtracts used from total scope accurately', () => {
  assert.equal(computeBalanceQty('2', '0'), '2');
  assert.equal(computeBalanceQty('4', '0'), '4');
  assert.equal(computeBalanceQty('1', '1'), '0');
  assert.equal(computeBalanceQty('', ''), '');
  assert.equal(computeBalanceQty('5', '-'), '5');
});

test('splitSerialLines parses newline and comma separated serial numbers', () => {
  assert.deepEqual(splitSerialLines('SY-2511PTC13765\nSY-2511PTC13766'), [
    'SY-2511PTC13765',
    'SY-2511PTC13766',
  ]);
  assert.deepEqual(splitSerialLines(' - '), []);
});

test('computeSheetMetrics sums Chandai GP inventory quantities and recalculates Total Scope = Used + Balance', () => {
  const sheet = createBharatNetChandaiSheet();
  const metrics = computeSheetMetrics(sheet);
  assert.equal(metrics.totalItems, 12);
  assert.equal(metrics.totalScopeSum, 12);
  assert.equal(metrics.usedQtySum, 6);
  assert.equal(metrics.balanceQtySum, 6);
  assert.equal(metrics.completionPercent, 50);
  // 1 (3a.i) + 2 (4a) + 2 (4c) + 4 (4b) + 2 (7a) + 8 (11a) = 19 serials
  assert.equal(metrics.serialCount, 19);
  assert.equal(metrics.signedCount, 1);

  // When Used Qty or Balance Qty changes, Total Scope dynamically resolves to Used + Balance
  const updatedSheet = {
    ...sheet,
    rows: sheet.rows.map((r) =>
      r.srNo === '4a' ? { ...r, usedQty: '3', balanceQty: '5' } : r
    ),
  };
  const updatedRow4a = updatedSheet.rows.find((r) => r.srNo === '4a')!;
  assert.equal(resolveRowQuantities(updatedRow4a, updatedSheet).totalScope, '8');
  const updatedMetrics = computeSheetMetrics(updatedSheet);
  assert.equal(updatedMetrics.usedQtySum, 9);
  assert.equal(updatedMetrics.balanceQtySum, 9);
  assert.equal(updatedMetrics.totalScopeSum, 18);
});

test('auditWorkbook flags duplicate serials across inventory sheets without false-positives on certificates', () => {
  const sheetA = createBharatNetChandaiSheet();
  const sheetB = createBharatNetChandaiSheet();
  sheetB.id = 'sheet_other_gp';
  sheetB.name = 'Other GP';
  const satCert = createSiteAcceptanceCertificateSheet();

  // Same-kind duplicate across two inventory sheets is caught
  const issuesSameKind = auditWorkbook([sheetA, sheetB]);
  const duplicatesSameKind = issuesSameKind.filter((i) => i.category === 'duplicate-serial');
  assert.ok(duplicatesSameKind.some((d) => d.message.includes('AT-3825-15-0330')));

  // Inventory + SAT Certificate for the same GP does not raise duplicate errors
  const issuesCrossKind = auditWorkbook([sheetA, satCert]);
  const duplicatesCrossKind = issuesCrossKind.filter((i) => i.category === 'duplicate-serial');
  assert.equal(duplicatesCrossKind.length, 0);
});

test('buildSerialIndex indexes nested sub-component serials and filterRows searches them', () => {
  const sheet = createBharatNetChandaiSheet();
  const index = buildSerialIndex([sheet]);
  assert.ok(index.some((e) => e.serial === 'GS03550M01226002014' && e.componentLabel === 'SOLAR_PANEL-1'));

  const filtered = filterRows(sheet.rows, 'vcgtynccmply01737', 'all', true);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].srNo, '7a');
});
