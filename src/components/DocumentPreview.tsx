import { useMemo, useState } from 'react';
import {
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DocumentSheet, ExportFormat, ExportOptions } from '../types/sheet';
import { renderSheetToSvg } from '../utils/svgRenderer';

interface DocumentPreviewProps {
  sheet: DocumentSheet;
  exportOptions: ExportOptions;
  readOnly?: boolean;
  onQuickExport: (format: ExportFormat) => void;
  onToggleWatermark: (enabled: boolean) => void;
  onWatermarkTextChange: (text: string) => void;
}

export function DocumentPreview({
  sheet,
  exportOptions,
  readOnly = false,
  onQuickExport,
  onToggleWatermark,
  onWatermarkTextChange,
}: DocumentPreviewProps) {
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [showSignatures, setShowSignatures] = useState(true);
  const [localWatermarkOverride, setLocalWatermarkOverride] = useState<boolean | null>(null);
  const [localWatermarkText, setLocalWatermarkText] = useState<string | null>(null);

  const effectiveWatermark =
    readOnly && localWatermarkOverride !== null ? localWatermarkOverride : sheet.showWatermark;
  const effectiveWatermarkText =
    readOnly && localWatermarkText !== null ? localWatermarkText : sheet.watermarkText;

  const previewSheet = useMemo(
    () =>
      readOnly && (localWatermarkOverride !== null || localWatermarkText !== null)
        ? {
            ...sheet,
            showWatermark: effectiveWatermark,
            watermarkText: effectiveWatermarkText,
          }
        : sheet,
    [sheet, readOnly, localWatermarkOverride, localWatermarkText, effectiveWatermark, effectiveWatermarkText]
  );

  const { svg } = useMemo(
    () =>
      renderSheetToSvg(previewSheet, {
        includeSignatures: showSignatures,
        includeWatermark: previewSheet.showWatermark,
      }),
    [previewSheet, showSignatures]
  );

  return (
    <div className="space-y-4">
      {/* Preview Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 'fit' ? 75 : Math.max(50, z - 15)))}
              aria-label="Zoom out preview"
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom('fit')}
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                zoom === 'fit'
                  ? 'border-[#0B4C6D] bg-sky-50 text-[#0B4C6D]'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {zoom === 'fit' ? 'Fit Width' : `${zoom}%`}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 'fit' ? 100 : Math.min(150, z + 15)))}
              aria-label="Zoom in preview"
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0B4C6D]"
            />
            <span>Include Signatures</span>
          </label>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={effectiveWatermark}
                onChange={(e) => {
                  if (readOnly) {
                    setLocalWatermarkOverride(e.target.checked);
                  } else {
                    onToggleWatermark(e.target.checked);
                  }
                }}
                className="h-4 w-4 rounded border-slate-300 text-[#0B4C6D]"
              />
              <span>Watermark</span>
            </label>
            {effectiveWatermark && (
              <input
                type="text"
                value={effectiveWatermarkText}
                onChange={(e) => {
                  if (readOnly) {
                    setLocalWatermarkText(e.target.value);
                  } else {
                    onWatermarkTextChange(e.target.value);
                  }
                }}
                aria-label="Watermark text"
                className="w-24 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-800"
              />
            )}
          </div>
        </div>

        {/* 1-Click Direct Format Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
            <span>PDF ({exportOptions.orientation})</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('png')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('svg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileCode2 className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('html')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <span>HTML</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickExport('json')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Rendered Vector Document Frame */}
      <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-200/70 p-4 sm:p-5">
        <div
          className="mx-auto bg-white shadow-lg [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
          style={{
            width: zoom === 'fit' ? '100%' : `${Math.round((1480 * zoom) / 100)}px`,
            maxWidth: zoom === 'fit' ? '1480px' : undefined,
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  );
}
