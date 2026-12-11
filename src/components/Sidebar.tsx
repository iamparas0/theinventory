import { useRef, useState } from 'react';
import {
  Copy,
  FileSpreadsheet,
  FileCheck2,
  FolderPlus,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DocumentSheet } from '../types/sheet';
import { computeSheetMetrics } from '../utils/sheetLogic';

interface SidebarProps {
  sheets: DocumentSheet[];
  activeSheetId: string;
  mobileOpen: boolean;
  readOnly?: boolean;
  onCloseMobile: () => void;
  onSelectSheet: (sheetId: string) => void;
  onCreateNewSheet: () => void;
  onDuplicateSheet: (sheetId: string) => void;
  onDeleteSheet: (sheetId: string) => void;
  onRenameSheet: (sheetId: string, newName: string) => void;
  onImportFile: (file: File) => void;
  onOpenReference: () => void;
}

export function Sidebar({
  sheets,
  activeSheetId,
  mobileOpen,
  readOnly = false,
  onCloseMobile,
  onSelectSheet,
  onCreateNewSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onRenameSheet,
  onImportFile,
  onOpenReference,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const startRename = (sheet: DocumentSheet) => {
    if (readOnly) return;
    setEditingId(sheet.id);
    setDraftName(sheet.name);
  };

  const commitRename = (sheetId: string) => {
    const trimmed = draftName.trim();
    if (trimmed && !readOnly) {
      onRenameSheet(sheetId, trimmed);
    }
    setEditingId(null);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <span className="text-xs font-semibold tracking-wide text-slate-500">
          Workbook Sheets ({sheets.length})
        </span>
        <div className="flex items-center gap-1">
          {!readOnly && (
            <button
              type="button"
              onClick={onCreateNewSheet}
              aria-label="Create new sheet from template"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#0B4C6D] hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-[#0B4C6D] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sheets sidebar"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sheet List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {sheets.map((sheet) => {
          const isActive = sheet.id === activeSheetId;
          const metrics = computeSheetMetrics(sheet);

          return (
            <div
              key={sheet.id}
              className={`group rounded-lg border transition-colors ${
                isActive
                  ? 'border-sky-200 bg-sky-50/70'
                  : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              {editingId === sheet.id ? (
                <div className="p-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => commitRename(sheet.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(sheet.id);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    aria-label="Rename sheet"
                    autoFocus
                    className="w-full rounded border border-sky-400 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-start gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSheet(sheet.id);
                      onCloseMobile();
                    }}
                    onDoubleClick={() => startRename(sheet)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#0B4C6D]"
                  >
                    {sheet.kind === 'certificate' ? (
                      <FileCheck2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isActive ? 'text-[#0B4C6D]' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <FileSpreadsheet
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isActive ? 'text-[#0B4C6D]' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-sm font-medium ${
                          isActive ? 'text-[#0B4C6D]' : 'text-slate-800'
                        }`}
                      >
                        {sheet.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        <span>{sheet.kind === 'certificate' ? 'Certificate' : 'Inventory'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{metrics.totalItems} rows</span>
                        <span aria-hidden="true">·</span>
                        <span>{metrics.completionPercent}%</span>
                      </div>
                    </div>
                  </button>

                  {!readOnly && (
                    <div className="hidden items-center gap-0.5 group-hover:flex group-focus-within:flex">
                      <button
                        type="button"
                        onClick={() => onDuplicateSheet(sheet.id)}
                        aria-label={`Duplicate ${sheet.name}`}
                        title="Duplicate sheet"
                        className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {sheets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteSheet(sheet.id)}
                          aria-label={`Delete ${sheet.name}`}
                          title="Delete sheet"
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="border-t border-slate-200 p-3 space-y-2">
        {readOnly ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">View-Only Access:</span> Sheet creation, imports, and deletions are restricted to Admins.
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportFile(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import Excel / CSV / JSON</span>
            </button>

            <button
              type="button"
              onClick={onCreateNewSheet}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Sheet or Certificate</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onOpenReference}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800"
        >
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>View Original Reference</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
