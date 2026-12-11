import { useState } from 'react';
import {
  CheckSquare,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Square,
  X,
} from 'lucide-react';
import type { DocumentSheet, ExportFormat, ExportOptions, WorkbookState } from '../types/sheet';

interface ExportModalProps {
  open: boolean;
  activeSheet: DocumentSheet;
  workbook: WorkbookState;
  options: ExportOptions;
  onChangeOptions: (next: ExportOptions) => void;
  onExportFormats: (formats: ExportFormat[]) => Promise<void>;
  onClose: () => void;
}

const FORMAT_CARDS: Array<{
  id: ExportFormat;
  label: string;
  ext: string;
  desc: string;
  supportsWorkbook: boolean;
  icon: typeof FileSpreadsheet;
}> = [
  {
    id: 'xlsx',
    label: 'Microsoft Excel',
    ext: '.XLSX',
    desc: 'Structured workbook with merged headers, sub-rows, and optional summary tab.',
    supportsWorkbook: true,
    icon: FileSpreadsheet,
  },
  {
    id: 'pdf',
    label: 'PDF Document',
    ext: '.PDF',
    desc: 'Print-ready document with configurable paper size, orientation, and signatures.',
    supportsWorkbook: true,
    icon: FileText,
  },
  {
    id: 'png',
    label: 'PNG Image',
    ext: '.PNG',
    desc: 'Lossless high-DPI raster image ideal for WhatsApp, email, and reports.',
    supportsWorkbook: false,
    icon: ImageIcon,
  },
  {
    id: 'jpeg',
    label: 'JPEG Image',
    ext: '.JPG',
    desc: 'Compact high-resolution image with crisp white background.',
    supportsWorkbook: false,
    icon: ImageIcon,
  },
  {
    id: 'svg',
    label: 'Vector Graphic',
    ext: '.SVG',
    desc: 'Infinite-resolution vector file editable in Illustrator, Figma, or Inkscape.',
    supportsWorkbook: false,
    icon: FileCode2,
  },
  {
    id: 'csv',
    label: 'Comma-Separated',
    ext: '.CSV',
    desc: 'UTF-8 spreadsheet CSV with configurable delimiter for ERP or database import.',
    supportsWorkbook: false,
    icon: FileSpreadsheet,
  },
  {
    id: 'html',
    label: 'Standalone HTML',
    ext: '.HTML',
    desc: 'Self-contained web & print document viewable offline in any browser.',
    supportsWorkbook: false,
    icon: Globe,
  },
  {
    id: 'json',
    label: 'Structured JSON',
    ext: '.JSON',
    desc: 'Full lossless schema backup re-importable into InfraSheet Studio.',
    supportsWorkbook: true,
    icon: FileJson,
  },
];

export function ExportModal({
  open,
  activeSheet,
  workbook,
  options,
  onChangeOptions,
  onExportFormats,
  onClose,
}: ExportModalProps) {
  const [selectedFormats, setSelectedFormats] = useState<ExportFormat[]>(['xlsx', 'pdf']);
  const [exporting, setExporting] = useState(false);

  if (!open) return null;

  const toggleFormat = (fmt: ExportFormat) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  };

  const handleBatchExport = async () => {
    if (selectedFormats.length === 0) return;
    setExporting(true);
    try {
      await onExportFormats(selectedFormats);
    } finally {
      setExporting(false);
    }
  };

  const handleSingleExport = async (fmt: ExportFormat) => {
    setExporting(true);
    try {
      await onExportFormats([fmt]);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Format Export Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Multi-Format Export Studio
            </h2>
            <p className="text-xs text-slate-500">
              Export "{activeSheet.name}" or all {workbook.sheets.length} workbook sheets across 8 formats.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Scope & Options Bar */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_1.15fr_1.15fr_0.9fr]">
            <div>
              <label
                htmlFor="export-scope"
                className="block text-xs font-semibold text-slate-700"
              >
                Export Scope
              </label>
              <select
                id="export-scope"
                value={options.scope}
                onChange={(e) =>
                  onChangeOptions({
                    ...options,
                    scope: e.target.value as ExportOptions['scope'],
                  })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="current">Current Sheet Only</option>
                <option value="workbook">
                  Entire Workbook ({workbook.sheets.length})
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="export-paper"
                className="block text-xs font-semibold text-slate-700"
              >
                PDF Paper & Layout
              </label>
              <div className="mt-1.5 flex gap-1.5">
                <select
                  id="export-paper"
                  aria-label="PDF paper size"
                  value={options.pageSize}
                  onChange={(e) =>
                    onChangeOptions({
                      ...options,
                      pageSize: e.target.value as ExportOptions['pageSize'],
                    })
                  }
                  className="w-[42%] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="a4">A4</option>
                  <option value="letter">Letter</option>
                  <option value="a3">A3</option>
                </select>
                <select
                  aria-label="PDF orientation"
                  value={options.orientation}
                  onChange={(e) =>
                    onChangeOptions({
                      ...options,
                      orientation: e.target.value as ExportOptions['orientation'],
                    })
                  }
                  className="w-[58%] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="export-scale"
                className="block text-xs font-semibold text-slate-700"
              >
                Image Scale & CSV
              </label>
              <div className="mt-1.5 flex gap-1.5">
                <select
                  id="export-scale"
                  aria-label="Image resolution scale"
                  value={options.imageScale}
                  onChange={(e) =>
                    onChangeOptions({
                      ...options,
                      imageScale: Number(e.target.value) as 1 | 2 | 3,
                    })
                  }
                  className="w-[54%] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value={1}>1x Std</option>
                  <option value={2}>2x Hi-Res</option>
                  <option value={3}>3x Ultra</option>
                </select>
                <select
                  aria-label="CSV delimiter"
                  value={options.csvDelimiter}
                  onChange={(e) =>
                    onChangeOptions({
                      ...options,
                      csvDelimiter: e.target.value as ExportOptions['csvDelimiter'],
                    })
                  }
                  className="w-[46%] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value=",">CSV (,)</option>
                  <option value=";">CSV (;)</option>
                  <option value={'\t'}>TSV</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.includeSignatures}
                  onChange={(e) =>
                    onChangeOptions({ ...options, includeSignatures: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Include Signatures</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.includeWatermark}
                  onChange={(e) =>
                    onChangeOptions({ ...options, includeWatermark: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Include Watermark</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.includeSummaryInExcel}
                  onChange={(e) =>
                    onChangeOptions({ ...options, includeSummaryInExcel: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Excel Summary Tab</span>
              </label>
            </div>
          </div>

          {/* Format Selection Grid */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500">
                Select Formats for Batch Export or Download Individually
              </h3>
              <button
                type="button"
                onClick={() =>
                  setSelectedFormats(
                    selectedFormats.length === FORMAT_CARDS.length
                      ? []
                      : FORMAT_CARDS.map((f) => f.id)
                  )
                }
                className="text-xs font-medium text-[#0B4C6D] hover:underline"
              >
                {selectedFormats.length === FORMAT_CARDS.length
                  ? 'Deselect All'
                  : 'Select All Formats'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FORMAT_CARDS.map((card) => {
                const Icon = card.icon;
                const isSelected = selectedFormats.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-[#0B4C6D] bg-sky-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFormat(card.id)}
                          aria-pressed={isSelected}
                          aria-label={`Select ${card.label} for batch export`}
                          className="flex items-center gap-2 text-left"
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-[#0B4C6D]" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="font-display text-sm font-semibold text-slate-900">
                            {card.label}
                          </span>
                        </button>
                        <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">{card.desc}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {card.ext}
                        {options.scope === 'workbook' && card.supportsWorkbook
                          ? ' · Multi-sheet'
                          : ''}
                      </span>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => handleSingleExport(card.id)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#0B4C6D] hover:bg-sky-100/70 disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <span className="text-xs text-slate-600 tabular-nums">
            {selectedFormats.length} format{selectedFormats.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={exporting || selectedFormats.length === 0}
              onClick={handleBatchExport}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B4C6D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {exporting
                  ? 'Generating Files...'
                  : `Export ${selectedFormats.length} Selected Format${
                      selectedFormats.length === 1 ? '' : 's'
                    }`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
