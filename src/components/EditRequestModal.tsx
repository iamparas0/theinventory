import { useEffect, useState } from 'react';
import { Calculator, Send, X } from 'lucide-react';
import type {
  DocumentSheet,
  EditRequestPatch,
  EditRequestType,
  InventoryRow,
} from '../types/sheet';
import { computeTotalScopeQty } from '../utils/sheetLogic';
import { deriveSiteKey, extractGpParts } from '../utils/siteOrganization';

export interface EditRequestModalContext {
  sheet: DocumentSheet;
  requestType: EditRequestType;
  row?: InventoryRow;
  initialPatch?: EditRequestPatch;
  siteKey?: string;
  siteLabel?: string;
}

interface EditRequestModalProps {
  context: EditRequestModalContext | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    siteKey: string;
    siteLabel: string;
    sheet: DocumentSheet;
    requestType: EditRequestType;
    rowId: string;
    srNo: string;
    itemDescription: string;
    proposedPatch: EditRequestPatch;
    previousSnapshot: EditRequestPatch;
    reason: string;
  }) => Promise<void>;
}

export function EditRequestModal({
  context,
  submitting,
  onClose,
  onSubmit,
}: EditRequestModalProps) {
  const [srNo, setSrNo] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('Nos');
  const [usedQty, setUsedQty] = useState('');
  const [balanceQty, setBalanceQty] = useState('');
  const [usedMakeModel, setUsedMakeModel] = useState('');
  const [usedSerialNumber, setUsedSerialNumber] = useState('');
  const [balanceMakeModel, setBalanceMakeModel] = useState('');
  const [balanceSerialNumber, setBalanceSerialNumber] = useState('');
  const [remark, setRemark] = useState('');
  const [subComponentId, setSubComponentId] = useState('');
  const [subComponentLabel, setSubComponentLabel] = useState('');
  const [subComponentSerial, setSubComponentSerial] = useState('');
  const [noteText, setNoteText] = useState('');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!context) return;
    setErrorMsg(null);
    const { requestType, row, initialPatch, sheet } = context;
    setReason('');

    if (requestType === 'site-note') {
      setNoteText(initialPatch?.noteText ?? '');
      setSubComponentId('');
      setSubComponentLabel('');
      setSubComponentSerial('');
      return;
    }

    if (requestType === 'add-row') {
      setSrNo(initialPatch?.srNo ?? String(sheet.rows.length + 1));
      setDescription(initialPatch?.description ?? '');
      setUnit(initialPatch?.unit ?? 'Nos');
      setUsedQty(initialPatch?.usedQty ?? '0');
      setBalanceQty(initialPatch?.balanceQty ?? '0');
      setUsedMakeModel(initialPatch?.usedMakeModel ?? '');
      setUsedSerialNumber(initialPatch?.usedSerialNumber ?? '');
      setBalanceMakeModel(initialPatch?.balanceMakeModel ?? '');
      setBalanceSerialNumber(initialPatch?.balanceSerialNumber ?? '');
      setRemark(initialPatch?.remark ?? '-');
      setSubComponentId('');
      setSubComponentLabel('');
      setSubComponentSerial('');
      return;
    }

    if (row) {
      setSrNo(row.srNo);
      setDescription(row.description);
      setUnit(row.unit);
      setUsedQty(initialPatch?.usedQty ?? row.usedQty);
      setBalanceQty(initialPatch?.balanceQty ?? row.balanceQty);
      setUsedMakeModel(initialPatch?.usedMakeModel ?? row.usedMakeModel);
      setUsedSerialNumber(initialPatch?.usedSerialNumber ?? row.usedSerialNumber);
      setBalanceMakeModel(initialPatch?.balanceMakeModel ?? row.balanceMakeModel);
      setBalanceSerialNumber(initialPatch?.balanceSerialNumber ?? row.balanceSerialNumber);
      setRemark(initialPatch?.remark ?? row.remark);

      const firstSub = row.usedSubComponents[0];
      const targetSubId = initialPatch?.subComponentId ?? firstSub?.id ?? '';
      const targetSub = row.usedSubComponents.find((s) => s.id === targetSubId);
      setSubComponentId(targetSubId);
      setSubComponentLabel(initialPatch?.subComponentLabel ?? targetSub?.componentLabel ?? '');
      setSubComponentSerial(initialPatch?.subComponentSerial ?? targetSub?.serialNumber ?? '');
    }
  }, [context]);

  if (!context) return null;

  const { sheet, requestType, row } = context;
  const gpParts = extractGpParts(sheet.metadata.gpLabel, sheet.name);
  const siteKey = context.siteKey ?? deriveSiteKey(sheet);
  const siteLabel = context.siteLabel ?? gpParts.displayName;
  const computedScope = computeTotalScopeQty(usedQty, balanceQty) || '0';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('Please provide a reason so the Admin can review this request.');
      return;
    }

    if (requestType === 'site-note') {
      if (!noteText.trim()) {
        setErrorMsg('Enter the field inspection note text.');
        return;
      }
      await onSubmit({
        siteKey,
        siteLabel,
        sheet,
        requestType: 'site-note',
        rowId: '',
        srNo: '',
        itemDescription: `Field Note · ${siteLabel}`,
        proposedPatch: { noteText: noteText.trim() },
        previousSnapshot: {},
        reason: reason.trim(),
      });
      return;
    }

    if (requestType === 'add-row') {
      if (!description.trim()) {
        setErrorMsg('Please enter an equipment or item description.');
        return;
      }
      await onSubmit({
        siteKey,
        siteLabel,
        sheet,
        requestType: 'add-row',
        rowId: '',
        srNo: srNo.trim(),
        itemDescription: description.trim(),
        proposedPatch: {
          srNo: srNo.trim(),
          description: description.trim(),
          unit: unit.trim() || 'Nos',
          usedQty: usedQty.trim() || '0',
          balanceQty: balanceQty.trim() || '0',
          usedMakeModel: usedMakeModel.trim(),
          usedSerialNumber: usedSerialNumber.trim(),
          balanceMakeModel: balanceMakeModel.trim(),
          balanceSerialNumber: balanceSerialNumber.trim(),
          remark: remark.trim() || '-',
        },
        previousSnapshot: {},
        reason: reason.trim(),
      });
      return;
    }

    if (!row) return;
    const prevSub = row.usedSubComponents.find((s) => s.id === subComponentId);
    const proposedPatch: EditRequestPatch = {
      usedQty: usedQty.trim(),
      balanceQty: balanceQty.trim(),
      usedMakeModel: usedMakeModel.trim(),
      usedSerialNumber: usedSerialNumber.trim(),
      balanceMakeModel: balanceMakeModel.trim(),
      balanceSerialNumber: balanceSerialNumber.trim(),
      remark: remark.trim(),
    };
    const previousSnapshot: EditRequestPatch = {
      usedQty: row.usedQty,
      balanceQty: row.balanceQty,
      usedMakeModel: row.usedMakeModel,
      usedSerialNumber: row.usedSerialNumber,
      balanceMakeModel: row.balanceMakeModel,
      balanceSerialNumber: row.balanceSerialNumber,
      remark: row.remark,
    };

    if (subComponentId && prevSub) {
      proposedPatch.subComponentId = subComponentId;
      proposedPatch.subComponentLabel = subComponentLabel || prevSub.componentLabel;
      proposedPatch.subComponentSerial = subComponentSerial.trim();
      previousSnapshot.subComponentId = prevSub.id;
      previousSnapshot.subComponentLabel = prevSub.componentLabel;
      previousSnapshot.subComponentSerial = prevSub.serialNumber;
    }

    await onSubmit({
      siteKey,
      siteLabel,
      sheet,
      requestType: 'row-edit',
      rowId: row.id,
      srNo: row.srNo,
      itemDescription: row.description,
      proposedPatch,
      previousSnapshot,
      reason: reason.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Submit Edit Request for Admin Approval"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {requestType === 'add-row'
                ? 'Request New Equipment Row'
                : requestType === 'site-note'
                  ? 'Request Site Inspection Note'
                  : `Request Edit — Row ${row?.srNo || '—'}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {siteLabel} · {sheet.name} (Submitted for Admin approval)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit request modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {requestType === 'site-note' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Field Inspection / Change Note *
              </label>
              <textarea
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Describe field verification finding or site status note..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>
          ) : (
            <>
              {requestType === 'add-row' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Sr. No.
                    </label>
                    <input
                      type="text"
                      value={srNo}
                      onChange={(e) => setSrNo(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Item Description *
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Equipment or material description"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div className="font-semibold text-slate-900">{row?.description}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Current: Used {row?.usedQty || '0'} + Balance {row?.balanceQty || '0'} = Total Scope {row?.totalScope || '0'}
                  </div>
                </div>
              )}

              {/* Quantity & Auto Total Scope Preview */}
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-sky-100 bg-sky-50/40 p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Used Qty
                  </label>
                  <input
                    type="text"
                    value={usedQty}
                    onChange={(e) => setUsedQty(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Balance Qty
                  </label>
                  <input
                    type="text"
                    value={balanceQty}
                    onChange={(e) => setBalanceQty(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
                <div>
                  <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#0B4C6D]">
                    <Calculator className="h-3 w-3" aria-hidden="true" />
                    <span>Total Scope</span>
                  </span>
                  <div className="rounded-md border border-sky-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#0B4C6D] tabular-nums">
                    {computedScope}
                  </div>
                </div>
              </div>

              {row && row.usedSubComponents.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Sub-Component Slot
                    </label>
                    <select
                      value={subComponentId}
                      onChange={(e) => {
                        const id = e.target.value;
                        const found = row.usedSubComponents.find((s) => s.id === id);
                        setSubComponentId(id);
                        setSubComponentLabel(found?.componentLabel ?? '');
                        setSubComponentSerial(found?.serialNumber ?? '');
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800"
                    >
                      {row.usedSubComponents.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.componentLabel} ({sub.serialNumber || 'EMPTY'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Proposed Sub-Component Serial
                    </label>
                    <input
                      type="text"
                      value={subComponentSerial}
                      onChange={(e) => setSubComponentSerial(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Used Make & Model
                  </label>
                  <input
                    type="text"
                    value={usedMakeModel}
                    onChange={(e) => setUsedMakeModel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Used Serial Number(s)
                  </label>
                  <textarea
                    rows={2}
                    value={usedSerialNumber}
                    onChange={(e) => setUsedSerialNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Balance Make & Model
                  </label>
                  <input
                    type="text"
                    value={balanceMakeModel}
                    onChange={(e) => setBalanceMakeModel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Balance Serial Number(s)
                  </label>
                  <textarea
                    rows={2}
                    value={balanceSerialNumber}
                    onChange={(e) => setBalanceSerialNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Remark
                </label>
                <input
                  type="text"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Reason for Change *
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this change is needed (e.g. Installed spare SFP at GP Chandai)..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? 'Submitting...' : 'Submit Edit Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
