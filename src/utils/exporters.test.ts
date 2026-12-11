import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { createBharatNetChandaiSheet } from '../data/seedWorkbook';
import { buildCsvString, buildWorkbookXlsxBinary } from './exporters';
import { buildStandaloneHtml, renderSheetToSvg } from './svgRenderer';

test('renderSheetToSvg generates valid SVG containing banner, serials, and signature', () => {
  const sheet = createBharatNetChandaiSheet();
  const { svg, width, height } = renderSheetToSvg(sheet, {
    includeSignatures: true,
    includeWatermark: true,
  });
  assert.ok(width === 1480);
  assert.ok(height > 500);
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('BHARATNET PHASE- III GP INVENTORY SHEET'));
  assert.ok(svg.includes('AT-3825-15-0330'));
  assert.ok(svg.includes('GS03550M01226002014'));
  assert.ok(svg.includes('SACHIN SINGH PARIHAR'));
  assert.ok(svg.includes('Page 1'));
});

test('buildCsvString outputs UTF-8 BOM, headers, and expanded sub-component rows', () => {
  const sheet = createBharatNetChandaiSheet();
  const csv = buildCsvString(sheet, { csvDelimiter: ',', includeMetadataInCsv: true });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('BHARATNET PHASE- III GP INVENTORY SHEET'));
  assert.ok(csv.includes('HUPS: DD2510574250067'));
  assert.ok(csv.includes('SOLAR_PANEL-2: GS03550M01226001997'));
});

test('buildWorkbookXlsxBinary creates readable XLSX workbook with summary and sheet tab', () => {
  const sheet = createBharatNetChandaiSheet();
  const bytes = buildWorkbookXlsxBinary([sheet], true);
  assert.ok(bytes.byteLength > 1000);
  const parsed = XLSX.read(bytes, { type: 'array' });
  assert.ok(parsed.SheetNames.includes('Workbook Summary'));
  assert.ok(parsed.SheetNames.includes('Chandai (147431) GP'));
});

test('buildStandaloneHtml wraps vector SVG inside valid print-ready HTML document', () => {
  const sheet = createBharatNetChandaiSheet();
  const html = buildStandaloneHtml(sheet);
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('@media print'));
});

test('exporters dynamically resolve Total Scope = Used Qty + Balance Qty', () => {
  const sheet = createBharatNetChandaiSheet();
  sheet.rows = sheet.rows.map((r) =>
    r.srNo === '4a' ? { ...r, usedQty: '3', balanceQty: '4' } : r
  );
  const csv = buildCsvString(sheet, { csvDelimiter: ',', includeMetadataInCsv: false });
  assert.ok(csv.includes('4a,SFP 10G with 40 km pluggable,Nos,7,3,'));
  const { svg } = renderSheetToSvg(sheet);
  assert.ok(svg.includes('>7</text>'));
});
