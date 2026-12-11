import test from 'node:test';
import assert from 'node:assert/strict';
import { createBharatNetChandaiSheet } from '../data/seedWorkbook';
import {
  applySerialToSheet,
  findSerialLocationsInSheet,
  parseScannedPayload,
  splitBatchScanInput,
  suggestTargetForSerial,
} from './serialScanner';

test('parseScannedPayload extracts serials from plain barcodes, key-value labels, and JSON QR', () => {
  assert.deepEqual(parseScannedPayload('  AT-3825-15-0330  '), {
    serial: 'AT-3825-15-0330',
  });
  assert.deepEqual(parseScannedPayload('HUPS : DD2510574250067'), {
    serial: 'DD2510574250067',
    extractedLabel: 'HUPS',
  });
  assert.deepEqual(
    parseScannedPayload('{"serial":"GS03550M01226009999","label":"SOLAR_PANEL-1","model":"Gautam Solar"}'),
    {
      serial: 'GS03550M01226009999',
      extractedLabel: 'SOLAR_PANEL-1',
      extractedMakeModel: 'Gautam Solar',
    }
  );
  assert.deepEqual(splitBatchScanInput('SY-1\nSY-2, SY-3; -'), ['SY-1', 'SY-2', 'SY-3']);
});

test('suggestTargetForSerial recognizes existing balance serials and hardware prefix patterns', () => {
  const sheet = createBharatNetChandaiSheet();

  // Existing balance serial in Row 4a
  const balanceHit = suggestTargetForSerial(sheet, 'SY-2511PTC13765');
  assert.ok(balanceHit);
  assert.equal(balanceHit.confidence, 'exact-match');
  assert.equal(balanceHit.srNo, '4a');
  assert.equal(balanceHit.bucket, 'balance');

  // Empty HUPS sub-component in Row 11b when scanning a new DD25... serial
  const hupsSuggestion = suggestTargetForSerial(sheet, 'DD2510574999999');
  assert.ok(hupsSuggestion);
  assert.equal(hupsSuggestion.srNo, '11b');
  assert.equal(hupsSuggestion.componentLabel, 'HUPS');
  assert.equal(hupsSuggestion.confidence, 'pattern-match');
});

test('applySerialToSheet auto-fills empty sub-components, moves balance to used, and edits existing serials', () => {
  const sheet = createBharatNetChandaiSheet();

  // 1. Fill empty HUPS slot in row 11b
  const row11b = sheet.rows.find((r) => r.srNo === '11b')!;
  const hupsSub = row11b.usedSubComponents.find((s) => s.componentLabel === 'HUPS')!;
  const step1 = applySerialToSheet(sheet, {
    rowId: row11b.id,
    bucket: 'used',
    subComponentId: hupsSub.id,
    serial: 'DD25109999999',
    syncUsedQty: true,
  });
  const updated11b = step1.sheet.rows.find((r) => r.id === row11b.id)!;
  assert.equal(
    updated11b.usedSubComponents.find((s) => s.id === hupsSub.id)?.serialNumber,
    'DD25109999999'
  );
  assert.equal(updated11b.usedQty, '1');
  assert.equal(updated11b.balanceQty, '0');
  assert.equal(updated11b.totalScope, '1');

  // 2. Move Balance serial SY-2511PTC13765 in row 4a to Used and auto-update Balance Qty & keep Total Scope = Used + Balance
  const row4a = step1.sheet.rows.find((r) => r.srNo === '4a')!;
  const step2 = applySerialToSheet(step1.sheet, {
    rowId: row4a.id,
    bucket: 'used',
    serial: 'SY-2511PTC13765',
    makeModel: 'Syrotech',
    moveFromBalanceIfPresent: true,
    syncUsedQty: true,
  });
  assert.equal(step2.movedFromBalance, true);
  const updated4a = step2.sheet.rows.find((r) => r.id === row4a.id)!;
  assert.equal(updated4a.usedSerialNumber, 'SY-2511PTC13765');
  assert.equal(updated4a.balanceSerialNumber, 'SY-2511PTC13766');
  assert.equal(updated4a.usedQty, '1');
  assert.equal(updated4a.balanceQty, '1');
  assert.equal(updated4a.totalScope, '2');

  // 3. Edit existing serial AT-3825-15-0330 in row 3a.i in place
  const row3ai = step2.sheet.rows.find((r) => r.srNo === '3a.i')!;
  const step3 = applySerialToSheet(step2.sheet, {
    rowId: row3ai.id,
    bucket: 'used',
    serial: 'AT-3825-15-0339',
    replaceOriginalSerial: 'AT-3825-15-0330',
  });
  const locsOld = findSerialLocationsInSheet(step3.sheet, 'AT-3825-15-0330');
  const locsNew = findSerialLocationsInSheet(step3.sheet, 'AT-3825-15-0339');
  assert.equal(locsOld.length, 0);
  assert.equal(locsNew.length, 1);
});
