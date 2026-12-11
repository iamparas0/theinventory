import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import type { DocumentSheet } from '../types/sheet';
import { auditWorkbook, buildSerialIndex } from '../utils/sheetLogic';

interface AuditPanelProps {
  sheets: DocumentSheet[];
  onJumpToRow: (sheetId: string, rowId?: string) => void;
}

export function AuditPanel({ sheets, onJumpToRow }: AuditPanelProps) {
  const [serialQuery, setSerialQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'error' | 'warning'>('all');

  const issues = useMemo(() => auditWorkbook(sheets), [sheets]);
  const serialIndex = useMemo(() => buildSerialIndex(sheets), [sheets]);

  const filteredIssues = useMemo(() => {
    if (categoryFilter === 'all') return issues;
    return issues.filter((i) => i.severity === categoryFilter);
  }, [issues, categoryFilter]);

  const filteredSerials = useMemo(() => {
    const q = serialQuery.trim().toLowerCase();
    if (!q) return serialIndex;
    return serialIndex.filter(
      (entry) =>
        entry.serial.toLowerCase().includes(q) ||
        entry.sheetName.toLowerCase().includes(q) ||
        entry.makeModel.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        (entry.componentLabel ?? '').toLowerCase().includes(q)
    );
  }, [serialIndex, serialQuery]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="space-y-6">
      {/* Audit Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Critical Discrepancies</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {errorCount}
            </span>
            <span className="text-xs text-slate-500">
              {errorCount === 0 ? 'All quantities & serials clean' : 'Duplicates or balance mismatches'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Verification Warnings</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {warningCount}
            </span>
            <span className="text-xs text-slate-500">Missing serials or pending signatures</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Indexed Asset Serials</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {serialIndex.length}
            </span>
            <span className="text-xs text-slate-500">Across {sheets.length} workbook sheets</span>
          </div>
        </div>
      </div>

      {/* Audit Findings */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Workbook Audit Checks
            </h2>
            <p className="text-xs text-slate-500">
              Automated validation of duplicate serials, quantity math, and representative sign-offs.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'error', 'warning'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCategoryFilter(mode)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  categoryFilter === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'all' ? `All (${issues.length})` : mode === 'error' ? `Errors (${errorCount})` : `Warnings (${warningCount})`}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="flex items-center gap-3 px-5 py-8 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>No issues found for the current filter. All audited sheets look consistent.</span>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredIssues.map((issue) => (
              <li
                key={issue.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50"
              >
                <div className="flex items-start gap-3">
                  {issue.severity === 'error' ? (
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      {issue.sheetName} · {issue.severity === 'error' ? 'Error' : 'Warning'}
                    </div>
                    <p className="text-xs text-slate-600">{issue.message}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToRow(issue.sheetId, issue.rowId)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0B4C6D] hover:bg-sky-50 whitespace-nowrap"
                >
                  Inspect Row
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Global Serial Registry */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Global Serial Number Registry
            </h2>
            <p className="text-xs text-slate-500">
              Search every hardware, SFP, battery, solar panel, and rack controller serial across all sheets.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              placeholder="Search serial, make, or GP..."
              aria-label="Search serial number registry"
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-2.5 font-semibold">Serial Number</th>
                <th className="px-4 py-2.5 font-semibold">Sheet</th>
                <th className="px-4 py-2.5 font-semibold">Sr. No.</th>
                <th className="px-4 py-2.5 font-semibold">Component / Item</th>
                <th className="px-4 py-2.5 font-semibold">Make & Model</th>
                <th className="px-4 py-2.5 font-semibold">Bucket</th>
                <th className="px-4 py-2.5 font-semibold text-right">Locate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSerials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No matching serial numbers found.
                  </td>
                </tr>
              ) : (
                filteredSerials.map((entry, idx) => (
                  <tr key={`${entry.sheetId}-${entry.rowId}-${entry.serial}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono font-semibold text-slate-900">
                      {entry.serial}
                    </td>
                    <td className="px-4 py-2 text-slate-700">{entry.sheetName}</td>
                    <td className="px-4 py-2 font-mono text-slate-600">{entry.srNo}</td>
                    <td className="px-4 py-2 text-slate-700">
                      {entry.componentLabel ? `${entry.componentLabel} — ` : ''}
                      <span className="line-clamp-1">{entry.description}</span>
                    </td>
                    <td className="px-4 py-2 text-slate-600">{entry.makeModel || '—'}</td>
                    <td className="px-4 py-2 text-slate-700 capitalize">{entry.bucket}</td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onJumpToRow(entry.sheetId, entry.rowId)}
                        className="text-xs font-medium text-[#0B4C6D] hover:underline"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
