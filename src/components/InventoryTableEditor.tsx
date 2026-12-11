import { Fragment } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CopyPlus,
  Edit3,
  Layers,
  Lock,
  PaintBucket,
  Plus,
  Trash2,
} from 'lucide-react';
import type { DocumentSheet, InventoryRow, SubComponentEntry } from '../types/sheet';
import {
  computeTotalScopeQty,
  isAutoCalcScopeEnabled,
  makeId,
  resolveRowQuantities,
  THEME_PRESETS,
} from '../utils/sheetLogic';
import { groupSubComponents } from '../utils/svgRenderer';
import { SignatureSection } from './SignatureSection';

interface InventoryTableEditorProps {
  sheet: DocumentSheet;
  visibleRows: InventoryRow[];
  highlightedRowId?: string | null;
  readOnly?: boolean;
  onUpdateSheet: (updater: (prev: DocumentSheet) => DocumentSheet) => void;
  onAddRow: () => void;
  onRequestRowEdit?: (row: InventoryRow) => void;
  onRequestAddRow?: () => void;
}

export function InventoryTableEditor({
  sheet,
  visibleRows,
  highlightedRowId,
  readOnly = false,
  onUpdateSheet,
  onAddRow,
  onRequestRowEdit,
  onRequestAddRow,
}: InventoryTableEditorProps) {
  const theme = THEME_PRESETS[sheet.themeId] ?? THEME_PRESETS['bharatnet-teal'];
  const border = theme.borderColor;

  const autoScope = isAutoCalcScopeEnabled(sheet);

  const updateRow = (rowId: string, patch: Partial<InventoryRow>) => {
    onUpdateSheet((prev) => {
      const prevAutoScope = isAutoCalcScopeEnabled(prev);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        rows: prev.rows.map((r) => {
          if (r.id !== rowId) return r;
          const merged = { ...r, ...patch };
          if (prevAutoScope && ('usedQty' in patch || 'balanceQty' in patch)) {
            merged.totalScope = computeTotalScopeQty(merged.usedQty, merged.balanceQty);
          }
          return merged;
        }),
      };
    });
  };

  const updateSubComponent = (
    rowId: string,
    subId: string,
    patch: Partial<SubComponentEntry>
  ) => {
    onUpdateSheet((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              usedSubComponents: r.usedSubComponents.map((s) =>
                s.id === subId ? { ...s, ...patch } : s
              ),
            }
          : r
      ),
    }));
  };

  const addSubComponent = (rowId: string) => {
    onUpdateSheet((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        const lastMake =
          r.usedSubComponents[r.usedSubComponents.length - 1]?.makeAndModel ||
          r.usedMakeModel ||
          '';
        return {
          ...r,
          usedSubComponents: [
            ...r.usedSubComponents,
            {
              id: makeId('sub'),
              makeAndModel: lastMake,
              componentLabel: 'COMPONENT',
              serialNumber: '',
            },
          ],
        };
      }),
    }));
  };

  const removeSubComponent = (rowId: string, subId: string) => {
    onUpdateSheet((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              usedSubComponents: r.usedSubComponents.filter((s) => s.id !== subId),
            }
          : r
      ),
    }));
  };

  const moveRow = (rowId: string, direction: -1 | 1) => {
    onUpdateSheet((prev) => {
      const idx = prev.rows.findIndex((r) => r.id === rowId);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.rows.length) return prev;
      const copy = [...prev.rows];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, updatedAt: new Date().toISOString(), rows: copy };
    });
  };

  const duplicateRow = (rowId: string) => {
    onUpdateSheet((prev) => {
      const idx = prev.rows.findIndex((r) => r.id === rowId);
      if (idx < 0) return prev;
      const src = prev.rows[idx];
      const clone: InventoryRow = {
        ...src,
        id: makeId('row'),
        srNo: src.srNo ? `${src.srNo}.copy` : '',
        usedSubComponents: src.usedSubComponents.map((s) => ({ ...s, id: makeId('sub') })),
      };
      const copy = [...prev.rows];
      copy.splice(idx + 1, 0, clone);
      return { ...prev, updatedAt: new Date().toISOString(), rows: copy };
    });
  };

  const deleteRow = (rowId: string) => {
    onUpdateSheet((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <div className="min-w-[960px] w-full">
          {/* Primary Banner Title */}
          <div
            className="px-4 py-2 text-center"
            style={{ backgroundColor: theme.headerBg, color: theme.headerText }}
          >
            <input
              type="text"
              value={sheet.bannerTitle}
              readOnly={readOnly}
              onChange={(e) =>
                !readOnly &&
                onUpdateSheet((prev) => ({
                  ...prev,
                  bannerTitle: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              aria-label="Document banner title"
              className="w-full bg-transparent text-center font-display text-base font-bold tracking-wide text-white placeholder:text-white/60 focus:bg-white/10 focus:outline-none rounded px-2 py-0.5"
            />
          </div>

          {/* Sub-Banner Metadata Bar */}
          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-b px-3 py-1"
            style={{
              backgroundColor: theme.subHeaderBg,
              color: theme.subHeaderText,
              borderColor: border,
            }}
          >
            <input
              type="text"
              value={sheet.metadata.blockLabel}
              readOnly={readOnly}
              onChange={(e) =>
                !readOnly &&
                onUpdateSheet((prev) => ({
                  ...prev,
                  metadata: { ...prev.metadata, blockLabel: e.target.value },
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="BLOCK - NAME (CODE)"
              aria-label="Block name and code"
              className="bg-transparent text-center sm:text-left text-xs font-bold tracking-wide focus:bg-white/70 focus:outline-none rounded px-1.5 py-0.5"
            />
            <input
              type="text"
              value={sheet.metadata.gpLabel}
              readOnly={readOnly}
              onChange={(e) =>
                !readOnly &&
                onUpdateSheet((prev) => ({
                  ...prev,
                  metadata: { ...prev.metadata, gpLabel: e.target.value },
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="GP - NAME (CODE)"
              aria-label="GP name and code"
              className="bg-transparent text-center text-xs font-bold tracking-wide focus:bg-white/70 focus:outline-none rounded px-1.5 py-0.5"
            />
            <input
              type="text"
              value={sheet.metadata.documentRef}
              readOnly={readOnly}
              onChange={(e) =>
                !readOnly &&
                onUpdateSheet((prev) => ({
                  ...prev,
                  metadata: { ...prev.metadata, documentRef: e.target.value },
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Document Ref / Certificate No."
              aria-label="Document reference number"
              className="bg-transparent text-center sm:text-right font-mono text-[11px] font-semibold focus:bg-white/70 focus:outline-none rounded px-1.5 py-0.5"
            />
          </div>

          {/* Optional Certificate Preamble */}
          {sheet.kind === 'certificate' && (
            <div
              className="border-b bg-slate-50/80 px-4 py-1.5"
              style={{ borderColor: border }}
            >
              <textarea
                rows={2}
                value={sheet.metadata.certificateStatement ?? ''}
                readOnly={readOnly}
                onChange={(e) =>
                  !readOnly &&
                  onUpdateSheet((prev) => ({
                    ...prev,
                    metadata: { ...prev.metadata, certificateStatement: e.target.value },
                    updatedAt: new Date().toISOString(),
                  }))
                }
                placeholder="Enter official certificate declaration / acceptance statement..."
                aria-label="Certificate statement"
                className="w-full resize-none bg-transparent text-center text-xs italic text-slate-700 focus:bg-white focus:outline-none rounded px-2 py-0.5"
              />
            </div>
          )}

          {/* Hierarchical Multi-Row Table */}
          <table className="w-full table-fixed border-collapse text-[11px] text-slate-900">
            <thead>
              <tr
                style={{
                  backgroundColor: theme.subHeaderBg,
                  color: theme.subHeaderText,
                }}
              >
                <th
                  rowSpan={2}
                  className="w-[44px] border px-0.5 py-1.5 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.srNo}
                </th>
                <th
                  rowSpan={2}
                  className="w-[17%] border px-1.5 py-1.5 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.description}
                </th>
                <th
                  rowSpan={2}
                  className="w-[48px] border px-0.5 py-1.5 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.unit}
                </th>
                <th
                  rowSpan={2}
                  className="w-[46px] border px-0.5 py-1.5 text-center font-bold leading-tight"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.totalScope}
                </th>
                <th
                  colSpan={3}
                  className="border px-1.5 py-1 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.usedGroupTitle}
                </th>
                <th
                  colSpan={3}
                  className="border px-1.5 py-1 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.balanceGroupTitle}
                </th>
                <th
                  rowSpan={2}
                  className="w-[52px] border px-0.5 py-1.5 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.remark}
                </th>
                <th
                  rowSpan={2}
                  className="no-print w-[68px] border px-0.5 py-1.5 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {readOnly ? 'Request' : 'Actions'}
                </th>
              </tr>
              <tr
                style={{
                  backgroundColor: theme.subHeaderBg,
                  color: theme.subHeaderText,
                }}
              >
                <th
                  className="w-[44px] border px-0.5 py-1 text-center font-bold leading-tight"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.usedQty}
                </th>
                <th
                  className="w-[11%] border px-1 py-1 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.usedMakeModel}
                </th>
                <th
                  className="w-[28%] border px-1 py-1 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.usedSerialNumber}
                </th>
                <th
                  className="w-[50px] border px-0.5 py-1 text-center font-bold leading-tight"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.balanceQty}
                </th>
                <th
                  className="w-[68px] border px-0.5 py-1 text-center font-bold leading-tight"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.balanceMakeModel}
                </th>
                <th
                  className="w-[112px] border px-1 py-1 text-center font-bold"
                  style={{ borderColor: border }}
                >
                  {sheet.columnLabels.balanceSerialNumber}
                </th>
              </tr>
            </thead>

            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="border px-6 py-12 text-center" style={{ borderColor: border }}>
                    <p className="text-sm font-medium text-slate-700">
                      No matching rows in this sheet.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Clear your search filter or add a new equipment row below.
                    </p>
                    <button
                      type="button"
                      onClick={readOnly ? onRequestAddRow : onAddRow}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#093e59]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{readOnly ? 'Request New Row' : 'Add Item Row'}</span>
                    </button>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const eff = resolveRowQuantities(row, sheet);
                  const isHighlighted = highlightedRowId === row.id;
                  const shadedBg = row.shaded ? theme.shadedRowBg : undefined;

                  return (
                    <tr
                      key={row.id}
                      data-row-id={row.id}
                      className={`group transition-colors ${
                        isHighlighted ? 'bg-amber-50' : 'hover:bg-sky-50/30'
                      }`}
                    >
                      {/* Sr. No. */}
                      <td
                        className="border p-0.5 text-center align-middle"
                        style={{ borderColor: border, backgroundColor: shadedBg }}
                      >
                        <input
                          type="text"
                          value={row.srNo}
                          readOnly={readOnly}
                          onChange={(e) => !readOnly && updateRow(row.id, { srNo: e.target.value })}
                          aria-label={`Serial code for row ${row.srNo || row.id}`}
                          className={`w-full bg-transparent text-center font-mono text-[11px] focus:bg-white focus:outline-none rounded py-0.5 ${
                            row.shaded ? 'italic' : ''
                          }`}
                        />
                      </td>

                      {/* Item Description */}
                      <td
                        className="border p-0.5 align-middle"
                        style={{ borderColor: border, backgroundColor: shadedBg }}
                      >
                        <textarea
                          rows={Math.max(1, Math.ceil(row.description.length / 26))}
                          value={row.description}
                          readOnly={readOnly}
                          onChange={(e) => !readOnly && updateRow(row.id, { description: e.target.value })}
                          placeholder="Equipment or clause description..."
                          aria-label={`Description for ${row.srNo || 'item'}`}
                          className={`w-full resize-none [field-sizing:content] bg-transparent text-center text-[11px] leading-tight focus:bg-white focus:outline-none rounded px-1 py-0.5 ${
                            row.shaded ? 'italic' : ''
                          }`}
                        />
                      </td>

                      {/* Unit */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        <input
                          type="text"
                          value={row.unit}
                          readOnly={readOnly}
                          onChange={(e) => !readOnly && updateRow(row.id, { unit: e.target.value })}
                          aria-label={`Unit for ${row.srNo || 'item'}`}
                          className="w-full bg-transparent text-center text-[11px] focus:bg-white focus:outline-none rounded py-0.5"
                        />
                      </td>

                      {/* Total Scope (= Used Qty + Balance Qty when Auto Scope is active) */}
                      <td
                        className={`border p-0.5 text-center align-middle ${
                          autoScope ? 'bg-slate-50/70' : ''
                        }`}
                        style={{ borderColor: border }}
                      >
                        {autoScope ? (
                          <span
                            title="Auto-calculated (Used Qty + Balance Qty)"
                            aria-label={`Total scope for ${row.srNo || 'item'}: ${eff.totalScope || 'blank'}`}
                            className="inline-block font-mono text-[11px] font-bold tabular-nums text-slate-900"
                          >
                            {eff.totalScope}
                          </span>
                        ) : (
                          <input
                            type="text"
                            value={row.totalScope}
                            readOnly={readOnly}
                            onChange={(e) => !readOnly && updateRow(row.id, { totalScope: e.target.value })}
                            aria-label={`Total scope for ${row.srNo || 'item'}`}
                            className="w-full bg-transparent text-center font-mono text-[11px] font-bold tabular-nums focus:bg-white focus:outline-none rounded py-0.5"
                          />
                        )}
                      </td>

                      {/* Used Qty */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        <input
                          type="text"
                          value={row.usedQty}
                          readOnly={readOnly}
                          onChange={(e) => !readOnly && updateRow(row.id, { usedQty: e.target.value })}
                          aria-label={`Used quantity for ${row.srNo || 'item'}`}
                          className="w-full bg-transparent text-center font-mono text-[11px] font-bold tabular-nums focus:bg-white focus:outline-none rounded py-0.5"
                        />
                      </td>

                      {/* Used Make & Model + Serial Number (handles nested sub-components) */}
                      {row.usedSubComponents.length > 0 ? (
                        <td colSpan={2} className="border p-0 align-top" style={{ borderColor: border }}>
                          <div className="divide-y" style={{ borderColor: border }}>
                            {groupSubComponents(row.usedSubComponents).map((grp, gIdx) => (
                              <div
                                key={`${row.id}_grp_${gIdx}`}
                                className="grid grid-cols-[28%_72%]"
                                style={{ borderColor: border }}
                              >
                                <div
                                  className="flex items-center justify-center border-r px-1 py-0.5 text-center"
                                  style={{ borderColor: border }}
                                >
                                  <textarea
                                    rows={grp.entries.length > 1 ? 2 : 1}
                                    value={grp.makeAndModel}
                                    readOnly={readOnly}
                                    onChange={(e) => {
                                      if (readOnly) return;
                                      const nextVal = e.target.value;
                                      onUpdateSheet((prev) => ({
                                        ...prev,
                                        updatedAt: new Date().toISOString(),
                                        rows: prev.rows.map((r) =>
                                          r.id === row.id
                                            ? {
                                                ...r,
                                                usedSubComponents: r.usedSubComponents.map((sub) =>
                                                  grp.entries.some((ge) => ge.id === sub.id)
                                                    ? { ...sub, makeAndModel: nextVal }
                                                    : sub
                                                ),
                                              }
                                            : r
                                        ),
                                      }));
                                    }}
                                    aria-label={`Make and model for ${row.srNo} group ${gIdx + 1}`}
                                    className="w-full resize-none [field-sizing:content] bg-transparent text-center text-[10px] font-bold leading-tight focus:bg-sky-50 focus:outline-none rounded"
                                  />
                                </div>

                                <div className="divide-y" style={{ borderColor: border }}>
                                  {grp.entries.map((sub) => (
                                    <div
                                      key={sub.id}
                                      className="flex items-center gap-0.5 px-1 py-0.5"
                                    >
                                      <input
                                        type="text"
                                        value={sub.componentLabel}
                                        readOnly={readOnly}
                                        onChange={(e) =>
                                          !readOnly &&
                                          updateSubComponent(row.id, sub.id, {
                                            componentLabel: e.target.value,
                                          })
                                        }
                                        placeholder="LABEL"
                                        aria-label={`Component label in ${row.srNo}`}
                                        className="w-[74px] shrink-0 bg-transparent text-[9.5px] font-bold text-slate-800 focus:bg-sky-50 focus:outline-none rounded px-0.5"
                                      />
                                      <span className="text-slate-400 font-bold text-[10px]">:</span>
                                      <input
                                        type="text"
                                        value={sub.serialNumber}
                                        readOnly={readOnly}
                                        onChange={(e) =>
                                          !readOnly &&
                                          updateSubComponent(row.id, sub.id, {
                                            serialNumber: e.target.value,
                                          })
                                        }
                                        placeholder="Serial number"
                                        aria-label={`Serial for ${sub.componentLabel || 'component'} in ${row.srNo}`}
                                        className="min-w-0 flex-1 bg-transparent font-mono text-[9.5px] font-bold tracking-tight text-slate-900 focus:bg-sky-50 focus:outline-none rounded px-0.5"
                                      />
                                      {!readOnly && (
                                        <button
                                          type="button"
                                          onClick={() => removeSubComponent(row.id, sub.id)}
                                          aria-label={`Remove ${sub.componentLabel || 'sub-component'} from ${row.srNo}`}
                                          className="no-print rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600"
                                        >
                                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      ) : (
                        <Fragment>
                          <td
                            className="border p-0.5 text-center align-middle"
                            style={{ borderColor: border }}
                          >
                            <textarea
                              rows={row.usedMakeModel.includes('\n') ? 2 : 1}
                              value={row.usedMakeModel}
                              readOnly={readOnly}
                              onChange={(e) =>
                                !readOnly && updateRow(row.id, { usedMakeModel: e.target.value })
                              }
                              aria-label={`Used make and model for ${row.srNo || 'item'}`}
                              className="w-full resize-none [field-sizing:content] bg-transparent text-center text-[10.5px] font-bold leading-tight focus:bg-white focus:outline-none rounded px-0.5 py-0.5"
                            />
                          </td>
                          <td
                            className="border p-0.5 text-center align-middle"
                            style={{ borderColor: border }}
                          >
                            <textarea
                              rows={Math.max(1, row.usedSerialNumber.split('\n').length)}
                              value={row.usedSerialNumber}
                              readOnly={readOnly}
                              onChange={(e) =>
                                !readOnly && updateRow(row.id, { usedSerialNumber: e.target.value })
                              }
                              aria-label={`Used serial numbers for ${row.srNo || 'item'}`}
                              className="w-full resize-none [field-sizing:content] bg-transparent text-center font-mono text-[10.5px] font-bold leading-tight focus:bg-white focus:outline-none rounded px-0.5 py-0.5"
                            />
                          </td>
                        </Fragment>
                      )}

                      {/* Balance Qty */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        {!autoScope && sheet.autoCalcBalance ? (
                          <span
                            title="Auto-calculated (Total Scope - Used Qty)"
                            className="inline-block font-mono text-[11px] font-bold tabular-nums text-slate-900"
                          >
                            {eff.balanceQty}
                          </span>
                        ) : (
                          <input
                            type="text"
                            value={row.balanceQty}
                            readOnly={readOnly}
                            onChange={(e) => !readOnly && updateRow(row.id, { balanceQty: e.target.value })}
                            aria-label={`Balance quantity for ${row.srNo || 'item'}`}
                            className="w-full bg-transparent text-center font-mono text-[11px] font-bold tabular-nums focus:bg-white focus:outline-none rounded py-0.5"
                          />
                        )}
                      </td>

                      {/* Balance Make & Model */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        <input
                          type="text"
                          value={row.balanceMakeModel}
                          readOnly={readOnly}
                          onChange={(e) =>
                            !readOnly && updateRow(row.id, { balanceMakeModel: e.target.value })
                          }
                          aria-label={`Balance make and model for ${row.srNo || 'item'}`}
                          className="w-full bg-transparent text-center text-[10.5px] font-bold focus:bg-white focus:outline-none rounded py-0.5"
                        />
                      </td>

                      {/* Balance Serial Number */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        <textarea
                          rows={Math.max(1, row.balanceSerialNumber.split('\n').length)}
                          value={row.balanceSerialNumber}
                          readOnly={readOnly}
                          onChange={(e) =>
                            !readOnly && updateRow(row.id, { balanceSerialNumber: e.target.value })
                          }
                          aria-label={`Balance serial numbers for ${row.srNo || 'item'}`}
                          className="w-full resize-none [field-sizing:content] bg-transparent text-center font-mono text-[10px] font-bold leading-tight focus:bg-white focus:outline-none rounded px-0.5 py-0.5"
                        />
                      </td>

                      {/* Remark */}
                      <td className="border p-0.5 text-center align-middle" style={{ borderColor: border }}>
                        <input
                          type="text"
                          value={row.remark}
                          readOnly={readOnly}
                          onChange={(e) => !readOnly && updateRow(row.id, { remark: e.target.value })}
                          aria-label={`Remark for ${row.srNo || 'item'}`}
                          className="w-full bg-transparent text-center text-[11px] focus:bg-white focus:outline-none rounded py-0.5"
                        />
                      </td>

                      {/* Row Controls */}
                      <td
                        className="no-print border p-0.5 text-center align-middle"
                        style={{ borderColor: border }}
                      >
                        {readOnly ? (
                          <button
                            type="button"
                            onClick={() => onRequestRowEdit?.(row)}
                            title="Raise edit request for this row"
                            aria-label={`Request edit for ${row.srNo || 'row'}`}
                            className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-1 text-[10px] font-semibold text-[#0B4C6D] hover:bg-sky-100 whitespace-nowrap"
                          >
                            <Edit3 className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Request</span>
                          </button>
                        ) : (
                          <div className="grid grid-cols-3 place-items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => addSubComponent(row.id)}
                              title="Add sub-component serial row"
                              aria-label={`Add sub-component to ${row.srNo || 'row'}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-sky-50 hover:text-[#0B4C6D]"
                            >
                              <Layers className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateRow(row.id, { shaded: !row.shaded })}
                              title="Toggle row highlight shading"
                              aria-label={`Toggle shading on ${row.srNo || 'row'}`}
                              className={`rounded p-0.5 ${
                                row.shaded
                                  ? 'bg-slate-200 text-slate-800'
                                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                              }`}
                            >
                              <PaintBucket className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveRow(row.id, -1)}
                              title="Move up"
                              aria-label={`Move ${row.srNo || 'row'} up`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveRow(row.id, 1)}
                              title="Move down"
                              aria-label={`Move ${row.srNo || 'row'} down`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateRow(row.id)}
                              title="Duplicate row"
                              aria-label={`Duplicate ${row.srNo || 'row'}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <CopyPlus className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteRow(row.id)}
                              title="Delete row"
                              aria-label={`Delete ${row.srNo || 'row'}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Signature Block */}
          <SignatureSection
            leftSignatory={sheet.leftSignatory}
            rightSignatory={sheet.rightSignatory}
            borderColor={border}
            readOnly={readOnly}
            onUpdateLeft={(updated) =>
              onUpdateSheet((prev) => ({
                ...prev,
                leftSignatory: updated,
                updatedAt: new Date().toISOString(),
              }))
            }
            onUpdateRight={(updated) =>
              onUpdateSheet((prev) => ({
                ...prev,
                rightSignatory: updated,
                updatedAt: new Date().toISOString(),
              }))
            }
          />
        </div>
      </div>

      {/* Add Row Footer */}
      <div className="no-print flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5">
        {readOnly ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>View-only mode. Click Request on any row to propose an update for Admin approval.</span>
            </span>
            <button
              type="button"
              onClick={onRequestAddRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B4C6D]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4C6D] transition-colors hover:bg-sky-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Request New Row</span>
            </button>
          </>
        ) : (
          <>
            <span className="text-xs text-slate-500">
              Tip: Click the layer icon on any row to nest sub-components (like HUPS, Rectifiers, or Solar Panels).
            </span>
            <button
              type="button"
              onClick={onAddRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Item Row</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
