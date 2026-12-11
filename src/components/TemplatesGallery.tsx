import { useState } from 'react';
import { FileCheck2, FileSpreadsheet, Layers, Lock, Plus } from 'lucide-react';
import { SHEET_TEMPLATES, type SheetTemplateDefinition } from '../data/seedWorkbook';
import type { DocumentSheet } from '../types/sheet';
import { makeId } from '../utils/sheetLogic';

interface TemplatesGalleryProps {
  readOnly?: boolean;
  onCreateFromTemplate: (sheet: DocumentSheet) => void;
  onBatchCreateSheets: (sheets: DocumentSheet[]) => void;
}

export function TemplatesGallery({
  readOnly = false,
  onCreateFromTemplate,
  onBatchCreateSheets,
}: TemplatesGalleryProps) {
  const [customNames, setCustomNames] = useState<Record<string, string>>({});
  const [batchBlock, setBatchBlock] = useState('BLOCK - TEONTHER(3962)');
  const [batchGpList, setBatchGpList] = useState(
    'GP - RAMPUR (147432)\nGP - SOHAGI (147433)\nGP - CHAKGHAT (147434)'
  );
  const [batchTemplateId, setBatchTemplateId] = useState('tpl-bharatnet-gp');

  const handleCreateSingle = (tpl: SheetTemplateDefinition) => {
    if (readOnly) return;
    const customName = customNames[tpl.id]?.trim();
    const sheet = tpl.create(customName || undefined);
    onCreateFromTemplate(sheet);
  };

  const handleBatchGenerate = () => {
    const tpl = SHEET_TEMPLATES.find((t) => t.id === batchTemplateId) ?? SHEET_TEMPLATES[0];
    const lines = batchGpList
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const generated = lines.map((gpLine) => {
      const base = tpl.create(gpLine.replace(/^GP\s*-\s*/i, ''));
      return {
        ...base,
        id: makeId('sheet'),
        metadata: {
          ...base.metadata,
          blockLabel: batchBlock.trim() || base.metadata.blockLabel,
          gpLabel: gpLine,
        },
      };
    });
    onBatchCreateSheets(generated);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          Inventory & Certificate Templates
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Start a new BharatNet GP inventory sheet, Site Acceptance Certificate, or Handover Certificate in one click.
        </p>
      </div>

      {readOnly && (
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            Creating new sheets or batch-generating GP templates is restricted to Admin accounts. You can inspect template structures below or raise an Edit Request on existing sheets.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SHEET_TEMPLATES.map((tpl) => (
          <div
            key={tpl.id}
            className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    {tpl.kind === 'certificate' ? 'Official Certificate' : 'Inventory Sheet'}
                  </div>
                  <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
                    {tpl.title}
                  </h3>
                </div>
                {tpl.kind === 'certificate' ? (
                  <FileCheck2 className="h-5 w-5 text-[#0B4C6D] shrink-0" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="h-5 w-5 text-[#0B4C6D] shrink-0" aria-hidden="true" />
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{tpl.description}</p>
            </div>

            <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4">
              <input
                type="text"
                value={customNames[tpl.id] ?? ''}
                onChange={(e) =>
                  setCustomNames((prev) => ({ ...prev, [tpl.id]: e.target.value }))
                }
                placeholder="Optional sheet tab name..."
                aria-label={`Custom tab name for ${tpl.title}`}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
              />
              <button
                type="button"
                disabled={readOnly}
                onClick={() => handleCreateSingle(tpl)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Sheet</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Multi-GP Batch Generator */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Batch Generate GP Sheets or Certificates
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Paste a list of Gram Panchayats (one per line) to generate pre-structured sheets across an entire Block in one action.
            </p>
          </div>
          <Layers className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label
                htmlFor="batch-block"
                className="block text-xs font-semibold text-slate-700"
              >
                Block Name & Code
              </label>
              <input
                id="batch-block"
                type="text"
                value={batchBlock}
                onChange={(e) => setBatchBlock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="batch-template"
                className="block text-xs font-semibold text-slate-700"
              >
                Template to Apply
              </label>
              <select
                id="batch-template"
                value={batchTemplateId}
                onChange={(e) => setBatchTemplateId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
              >
                {SHEET_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="batch-gps"
              className="block text-xs font-semibold text-slate-700"
            >
              GP List (one per line)
            </label>
            <textarea
              id="batch-gps"
              rows={4}
              value={batchGpList}
              onChange={(e) => setBatchGpList(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={readOnly}
            onClick={handleBatchGenerate}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Generate Batch Sheets</span>
          </button>
        </div>
      </section>
    </div>
  );
}
