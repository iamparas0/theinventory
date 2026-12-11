import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  History,
  LayoutGrid,
  List,
  MapPin,
  MessageSquarePlus,
  PenTool,
  Plus,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AuditIssue,
  DocumentSheet,
  SiteChangeCategory,
  UserRole,
  WorkbookState,
} from '../types/sheet';
import type { WorkspaceTab } from './TopBar';
import {
  organizeSitesFromWorkbook,
  type SiteOrganizationSummary,
  type SiteStatus,
} from '../utils/siteOrganization';

interface SiteOrganizationViewProps {
  workbook: WorkbookState;
  issues: AuditIssue[];
  userRole?: UserRole;
  selectedSiteKey: string | null;
  onSelectSiteKey: (siteKey: string | null) => void;
  onSelectSheetAndGo: (
    sheetId: string,
    targetTab: WorkspaceTab,
    rowId?: string
  ) => void;
  onCreateSite: (params: {
    gpName: string;
    gpCode: string;
    blockLabel: string;
    locationCode: string;
    includeInventory: boolean;
    includeCertificate: boolean;
  }) => void;
  onAddSheetToSite: (
    site: SiteOrganizationSummary,
    docType: 'inventory' | 'sat-certificate' | 'handover-certificate'
  ) => void;
  onAddSiteNote: (siteKey: string, siteLabel: string, note: string) => void;
  onRequestSiteNote?: (
    siteKey: string,
    siteLabel: string,
    primarySheet: DocumentSheet,
    note: string
  ) => Promise<void>;
}

const STATUS_BADGE_STYLES: Record<SiteStatus, string> = {
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  'In Progress': 'border-sky-200 bg-sky-50 text-sky-800',
  'Pending Sign-off': 'border-amber-200 bg-amber-50 text-amber-800',
  'Attention Needed': 'border-red-200 bg-red-50 text-red-800',
};

const CHANGE_CATEGORY_META: Record<
  SiteChangeCategory,
  { label: string; tone: string }
> = {
  'site-created': {
    label: 'Site Registered',
    tone: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  },
  'serial-scanned': {
    label: 'Serial Scan',
    tone: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  'cell-edited': {
    label: 'Cell Edit',
    tone: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  'signature-updated': {
    label: 'Sign-off',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  'sheet-created': {
    label: 'Sheet Created',
    tone: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  },
  'sheet-updated': {
    label: 'Sheet Meta',
    tone: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  import: {
    label: 'Imported',
    tone: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  },
  'sheet-deleted': {
    label: 'Removed',
    tone: 'border-red-200 bg-red-50 text-red-800',
  },
  note: {
    label: 'Field Note',
    tone: 'border-purple-200 bg-purple-50 text-purple-800',
  },
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ChangeCategoryIcon({ category }: { category: SiteChangeCategory }) {
  switch (category) {
    case 'serial-scanned':
      return <ScanLine className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />;
    case 'signature-updated':
      return <PenTool className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />;
    case 'site-created':
    case 'sheet-created':
      return <FilePlus2 className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />;
    case 'sheet-updated':
    case 'import':
      return <FileSpreadsheet className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />;
    case 'sheet-deleted':
      return <AlertTriangle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />;
    case 'note':
      return <MessageSquarePlus className="h-3.5 w-3.5 text-purple-700" aria-hidden="true" />;
    default:
      return <Edit3 className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />;
  }
}

export function SiteOrganizationView({
  workbook,
  issues,
  userRole = 'admin',
  selectedSiteKey,
  onSelectSiteKey,
  onSelectSheetAndGo,
  onCreateSite,
  onAddSheetToSite,
  onAddSiteNote,
  onRequestSiteNote,
}: SiteOrganizationViewProps) {
  const isAdmin = userRole === 'admin';
  const sites = useMemo(
    () => organizeSitesFromWorkbook(workbook, issues),
    [workbook, issues]
  );

  // Overview state
  const [searchQuery, setSearchQuery] = useState('');
  const [blockFilter, setBlockFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SiteStatus>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [showNewSiteForm, setShowNewSiteForm] = useState(false);

  // New site form fields
  const [newGpName, setNewGpName] = useState('');
  const [newGpCode, setNewGpCode] = useState('');
  const [newBlockLabel, setNewBlockLabel] = useState('BLOCK - TEONTHER(3962)');
  const [newLocationCode, setNewLocationCode] = useState('MP-REWA-TEONTHER');
  const [newIncludeInv, setNewIncludeInv] = useState(true);
  const [newIncludeCert, setNewIncludeCert] = useState(true);
  const [formError, setFormError] = useState('');

  // Site Detail state
  const [detailEquipQuery, setDetailEquipQuery] = useState('');
  const [detailSheetFilter, setDetailSheetFilter] = useState<string>('all');
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<'all' | SiteChangeCategory>('all');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [manualNoteInput, setManualNoteInput] = useState('');

  const selectedSite = useMemo(
    () => (selectedSiteKey ? sites.find((s) => s.siteKey === selectedSiteKey) ?? null : null),
    [sites, selectedSiteKey]
  );

  const uniqueBlocks = useMemo(() => {
    const set = new Set<string>();
    for (const s of sites) {
      if (s.blockLabel) set.add(s.blockLabel);
    }
    return Array.from(set).sort();
  }, [sites]);

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sites.filter((site) => {
      if (blockFilter !== 'all' && site.blockLabel !== blockFilter) return false;
      if (statusFilter !== 'all' && site.status !== statusFilter) return false;
      if (!q) return true;
      const inMeta =
        site.displayName.toLowerCase().includes(q) ||
        site.gpLabel.toLowerCase().includes(q) ||
        site.blockLabel.toLowerCase().includes(q) ||
        site.locationCode.toLowerCase().includes(q);
      if (inMeta) return true;
      return site.equipmentRows.some(
        (r) =>
          r.description.toLowerCase().includes(q) ||
          r.serials.some((ser) => ser.toLowerCase().includes(q))
      );
    });
  }, [sites, searchQuery, blockFilter, statusFilter]);

  const portfolioStats = useMemo(() => {
    const totalSites = sites.length;
    const completedSites = sites.filter((s) => s.status === 'Completed').length;
    const totalSheets = workbook.sheets.length;
    const scopeSum = sites.reduce((acc, s) => acc + s.totalScopeSum, 0);
    const usedSum = sites.reduce((acc, s) => acc + s.usedQtySum, 0);
    const deploymentPct = scopeSum > 0 ? Math.min(100, Math.round((usedSum / scopeSum) * 100)) : 0;
    const totalLogs = (workbook.changeLogs ?? []).length;
    return { totalSites, completedSites, totalSheets, scopeSum, usedSum, deploymentPct, totalLogs };
  }, [sites, workbook.sheets.length, workbook.changeLogs]);

  const handleOpenSite = (siteKey: string) => {
    setDetailEquipQuery('');
    setDetailSheetFilter('all');
    setHistoryCategoryFilter('all');
    setHistorySearchQuery('');
    onSelectSiteKey(siteKey);
  };

  const handleCreateNewSiteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newGpName.trim();
    if (!trimmedName) {
      setFormError('Please enter a GP / Site name.');
      return;
    }
    if (!newIncludeInv && !newIncludeCert) {
      setFormError('Select at least one document type (Inventory Sheet or SAT Certificate).');
      return;
    }
    setFormError('');
    onCreateSite({
      gpName: trimmedName,
      gpCode: newGpCode.trim(),
      blockLabel: newBlockLabel.trim() || 'BLOCK - TEONTHER(3962)',
      locationCode: newLocationCode.trim(),
      includeInventory: newIncludeInv,
      includeCertificate: newIncludeCert,
    });
    setNewGpName('');
    setNewGpCode('');
    setShowNewSiteForm(false);
  };

  // ==================== SITE DETAIL & HISTORY VIEW ====================
  if (selectedSite) {
    const primarySheet: DocumentSheet =
      selectedSite.sheets.find((s) => s.kind === 'inventory') ?? selectedSite.sheets[0];

    const filteredEquipment = selectedSite.equipmentRows.filter((row) => {
      if (detailSheetFilter !== 'all' && row.sheetId !== detailSheetFilter) return false;
      const q = detailEquipQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        row.srNo.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.makeModel.toLowerCase().includes(q) ||
        row.serials.some((s) => s.toLowerCase().includes(q))
      );
    });

    const filteredHistory = selectedSite.changeHistory.filter((entry) => {
      if (historyCategoryFilter !== 'all' && entry.category !== historyCategoryFilter) return false;
      const q = historySearchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        (entry.detail ?? '').toLowerCase().includes(q) ||
        (entry.sheetName ?? '').toLowerCase().includes(q)
      );
    });

    const handleNoteSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = manualNoteInput.trim();
      if (!trimmed) return;
      if (isAdmin) {
        onAddSiteNote(selectedSite.siteKey, selectedSite.displayName, trimmed);
      } else if (onRequestSiteNote && primarySheet) {
        void onRequestSiteNote(
          selectedSite.siteKey,
          selectedSite.displayName,
          primarySheet,
          trimmed
        );
      }
      setManualNoteInput('');
    };

    return (
      <div className="space-y-5">
        {/* Site Detail Header */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <button
                type="button"
                onClick={() => onSelectSiteKey(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4C6D] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to All Sites</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {selectedSite.displayName}
                </h2>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                    STATUS_BADGE_STYLES[selectedSite.status]
                  }`}
                >
                  {selectedSite.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>{selectedSite.blockLabel}</span>
                </span>
                {selectedSite.locationCode && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{selectedSite.locationCode}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Last activity {formatTimestamp(selectedSite.lastUpdatedAt)}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {primarySheet && (
                <button
                  type="button"
                  onClick={() => onSelectSheetAndGo(primarySheet.id, 'scanner')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <ScanLine className="h-3.5 w-3.5 text-[#0B4C6D]" aria-hidden="true" />
                  <span>Scan Serials</span>
                </button>
              )}
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => onAddSheetToSite(selectedSite, 'sat-certificate')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>+ SAT Cert</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddSheetToSite(selectedSite, 'handover-certificate')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0B4C6D]" aria-hidden="true" />
                    <span>+ Handover Cert</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddSheetToSite(selectedSite, 'inventory')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#093e59] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Inventory Sheet</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Site KPI Row */}
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="text-xs text-slate-500">Deployment Progress</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {selectedSite.completionPercent}%
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {selectedSite.usedQtySum}/{selectedSite.totalScopeSum} used
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#0B4C6D] transition-all"
                  style={{ width: `${selectedSite.completionPercent}%` }}
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="text-xs text-slate-500">Balance Quantity</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-amber-700 tabular-nums">
                  {selectedSite.balanceQtySum}
                </span>
                <span className="text-xs text-slate-500">
                  {selectedSite.inventoryCount} inv · {selectedSite.certificateCount} cert
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="text-xs text-slate-500">Tracked Serials</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {selectedSite.serialCount}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {selectedSite.signedCount}/{selectedSite.totalSignSlots} sign-offs
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div className="text-xs text-slate-500">Change History</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-[#0B4C6D] tabular-nums">
                  {selectedSite.changeHistory.length}
                </span>
                <span className="text-xs text-slate-500">
                  {selectedSite.issueCount === 0
                    ? '0 audit alerts'
                    : `${selectedSite.issueCount} audit alert(s)`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Site Documents Strip */}
        <section aria-label="Site Documents" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Site Sheets & Certificates ({selectedSite.sheets.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {selectedSite.sheets.map((doc) => {
              const docSigned =
                (doc.leftSignatory.signatureDataUrl ? 1 : 0) +
                (doc.rightSignatory.signatureDataUrl ? 1 : 0);
              return (
                <div
                  key={doc.id}
                  className="min-w-0 flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            doc.kind === 'certificate'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-sky-50 text-sky-800'
                          }`}
                        >
                          {doc.kind === 'certificate' ? 'Certificate' : 'Inventory Sheet'}
                        </span>
                        <span className="truncate font-mono text-xs text-slate-500">
                          {doc.metadata.documentRef || 'Unnumbered'}
                        </span>
                      </div>
                      <h4 className="mt-1 truncate text-sm font-bold text-slate-900">
                        {doc.name}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {doc.rows.length} rows · {docSigned}/2 signatures · Updated{' '}
                        {formatTimestamp(doc.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => onSelectSheetAndGo(doc.id, 'editor')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#093e59]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isAdmin ? 'Open in Editor' : 'View Sheet'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSheetAndGo(doc.id, 'scanner')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Scan Serials</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSheetAndGo(doc.id, 'preview')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Main 12-Col Detail Split: Left = Site Data & Signatories | Right = Change History */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left: Site Equipment & Serial Data + Signatories */}
          <div className="min-w-0 space-y-5 xl:col-span-7">
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Site Equipment & Serial Data
                  </h3>
                  <p className="text-xs text-slate-500">
                    All equipment line items, quantities, and serial numbers across this site&apos;s documents.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedSite.sheets.length > 1 && (
                    <select
                      aria-label="Filter equipment by document"
                      value={detailSheetFilter}
                      onChange={(e) => setDetailSheetFilter(e.target.value)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    >
                      <option value="all">All Documents</option>
                      {selectedSite.sheets.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="relative w-48">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={detailEquipQuery}
                      onChange={(e) => setDetailEquipQuery(e.target.value)}
                      placeholder="Filter item or serial..."
                      aria-label="Filter site equipment"
                      className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2.5">Sr.</th>
                      <th className="px-3 py-2.5">Equipment / Item</th>
                      <th className="px-3 py-2.5 text-right">Used / Scope</th>
                      <th className="px-3 py-2.5">Make & Model</th>
                      <th className="px-3 py-2.5">Serial Numbers</th>
                      <th className="px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEquipment.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                          No matching equipment rows found.
                        </td>
                      </tr>
                    ) : (
                      filteredEquipment.map((row) => (
                        <tr
                          key={`${row.sheetId}_${row.rowId}`}
                          className="hover:bg-slate-50/80"
                        >
                          <td className="px-3 py-2.5 align-top font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {row.srNo || '—'}
                          </td>
                          <td className="px-3 py-2.5 align-top min-w-[180px]">
                            <div className="font-medium text-slate-900 line-clamp-2">
                              {row.description}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {row.sheetName}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top text-right font-mono whitespace-nowrap tabular-nums">
                            <span className="font-semibold text-slate-900">
                              {row.usedQty || '0'}
                            </span>
                            <span className="text-slate-400"> / {row.totalScope || '0'}</span>
                            {Number(row.balanceQty) > 0 && (
                              <div className="text-[11px] text-amber-700">
                                Bal: {row.balanceQty}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top text-slate-700">
                            {row.makeModel.replace(/\n+/g, ' ')}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            {row.serials.length > 0 ? (
                              <div className="space-y-0.5 font-mono text-[11px] text-slate-800">
                                {row.serials.slice(0, 4).map((ser, idx) => (
                                  <div key={`${ser}_${idx}`} className="whitespace-nowrap">
                                    {ser}
                                  </div>
                                ))}
                                {row.serials.length > 4 && (
                                  <div className="text-[11px] font-sans text-slate-500">
                                    +{row.serials.length - 4} more
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectSheetAndGo(row.sheetId, 'editor', row.rowId)
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#0B4C6D] hover:bg-sky-50"
                            >
                              <span>{isAdmin ? 'Edit' : 'View'}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Signatory Status */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Sign-off & Verification Status
              </h3>
              <div className="space-y-2.5">
                {selectedSite.sheets.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                      <span className="truncate">{doc.name}</span>
                      <button
                        type="button"
                        onClick={() => onSelectSheetAndGo(doc.id, 'editor')}
                        className="text-[11px] font-medium text-[#0B4C6D] hover:underline shrink-0"
                      >
                        {isAdmin ? 'Manage Sign-off' : 'View Sign-off'}
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {[doc.leftSignatory, doc.rightSignatory].map((sig, idx) => {
                        const isSigned = Boolean(sig.signatureDataUrl);
                        return (
                          <div
                            key={`${doc.id}_sig_${idx}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                {sig.roleTitle}
                              </div>
                              <div className="truncate font-medium text-slate-800">
                                {sig.name || 'Not assigned'}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                isSigned
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {isSigned ? (sig.date ? `Signed ${sig.date}` : 'Signed') : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Site Change History Timeline */}
          <div className="min-w-0 xl:col-span-5">
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#0B4C6D]" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      History of Changes
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {filteredHistory.length} events
                  </span>
                </div>

                {/* Add Field Inspection Note */}
                <form onSubmit={handleNoteSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={manualNoteInput}
                    onChange={(e) => setManualNoteInput(e.target.value)}
                    placeholder={
                      isAdmin
                        ? 'Add field inspection or change note...'
                        : 'Raise a field note request for Admin approval...'
                    }
                    aria-label="Add site inspection note"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!manualNoteInput.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B4C6D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    <span>{isAdmin ? 'Log Note' : 'Request Note'}</span>
                  </button>
                </form>

                {/* History Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter history by change type"
                    value={historyCategoryFilter}
                    onChange={(e) =>
                      setHistoryCategoryFilter(e.target.value as 'all' | SiteChangeCategory)
                    }
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  >
                    <option value="all">All Change Types</option>
                    <option value="serial-scanned">Serial Scans</option>
                    <option value="cell-edited">Cell Edits</option>
                    <option value="signature-updated">Sign-offs</option>
                    <option value="site-created">Site Registered</option>
                    <option value="sheet-created">Sheet Created</option>
                    <option value="sheet-updated">Sheet Metadata</option>
                    <option value="import">Imports</option>
                    <option value="note">Field Notes</option>
                  </select>

                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={historySearchQuery}
                      onChange={(e) => setHistorySearchQuery(e.target.value)}
                      placeholder="Search history..."
                      aria-label="Search site change history"
                      className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
                {filteredHistory.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    No change history recorded for this filter yet. Edits, serial scans, sign-offs, and notes appear here automatically.
                  </div>
                ) : (
                  filteredHistory.map((entry) => {
                    const meta = CHANGE_CATEGORY_META[entry.category];
                    return (
                      <div key={entry.id} className="p-4 hover:bg-slate-50/70">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                            <ChangeCategoryIcon category={entry.category} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.tone}`}
                              >
                                {meta.label}
                              </span>
                              <time className="font-mono text-[11px] text-slate-400">
                                {formatTimestamp(entry.timestamp)}
                              </time>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 leading-relaxed">
                              {entry.summary}
                            </p>
                            {entry.detail && (
                              <p className="text-[11px] text-slate-500 break-words">
                                {entry.detail}
                              </p>
                            )}
                            {entry.sheetId && (
                              <button
                                type="button"
                                onClick={() => onSelectSheetAndGo(entry.sheetId!, 'editor')}
                                className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium text-[#0B4C6D] hover:underline"
                              >
                                <span>Open {entry.sheetName || 'Sheet'}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ALL SITES DASHBOARD OVERVIEW ====================
  return (
    <div className="space-y-5">
      {/* Header & + New Site CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Site Organization Dashboard
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            All Gram Panchayat sites grouped with live deployment progress, linked certificates, and automatic change history.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowNewSiteForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#093e59] whitespace-nowrap shrink-0"
          >
            {showNewSiteForm ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close Form</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Site</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline Create New Site Form */}
      {isAdmin && showNewSiteForm && (
        <form
          onSubmit={handleCreateNewSiteSubmit}
          className="rounded-xl border border-[#0B4C6D]/30 bg-white p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Register New GP Site
              </h3>
              <p className="text-xs text-slate-500">
                Creates organized inventory & certificate documents grouped under this GP site.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                GP / Site Name *
              </label>
              <input
                type="text"
                value={newGpName}
                onChange={(e) => setNewGpName(e.target.value)}
                placeholder="e.g. CHAKGHAT"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                GP / LGD Code
              </label>
              <input
                type="text"
                value={newGpCode}
                onChange={(e) => setNewGpCode(e.target.value)}
                placeholder="e.g. 147434"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Block Label
              </label>
              <input
                type="text"
                value={newBlockLabel}
                onChange={(e) => setNewBlockLabel(e.target.value)}
                placeholder="BLOCK - TEONTHER(3962)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Location Code
              </label>
              <input
                type="text"
                value={newLocationCode}
                onChange={(e) => setNewLocationCode(e.target.value)}
                placeholder="MP-REWA-TEONTHER"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIncludeInv}
                  onChange={(e) => setNewIncludeInv(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Include BharatNet GP Inventory Sheet</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIncludeCert}
                  onChange={(e) => setNewIncludeCert(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Include SAT Certificate</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {formError && <span className="text-xs font-medium text-red-600">{formError}</span>}
              <button
                type="button"
                onClick={() => setShowNewSiteForm(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0B4C6D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#093e59]"
              >
                Create Site
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Portfolio KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-500">Organized Sites</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {portfolioStats.totalSites}
            </span>
            <span className="text-xs text-emerald-700 tabular-nums">
              {portfolioStats.completedSites} completed
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-500">Documents Across Sites</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {portfolioStats.totalSheets}
            </span>
            <span className="text-xs text-slate-500">sheets & certificates</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-500">Portfolio Deployment</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-[#0B4C6D] tabular-nums">
              {portfolioStats.deploymentPct}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {portfolioStats.usedSum}/{portfolioStats.scopeSum} units
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-500">Recorded Changes</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {portfolioStats.totalLogs}
            </span>
            <span className="text-xs text-slate-500">
              {issues.length === 0 ? 'clean audit' : `${issues.length} alert(s)`}
            </span>
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search GP, code, block, serial..."
              aria-label="Search sites"
              className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by block"
            value={blockFilter}
            onChange={(e) => setBlockFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Blocks</option>
            {uniqueBlocks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
            {(
              ['all', 'In Progress', 'Completed', 'Pending Sign-off', 'Attention Needed'] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            aria-label="Cards view"
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              viewMode === 'cards'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Table view"
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Empty Filter State */}
      {filteredSites.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No sites match the current filters. Try clearing your search or create a new GP site.
        </div>
      ) : viewMode === 'cards' ? (
        /* Site Cards Dashboard Grid */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredSites.map((site) => {
            const latestChange = site.changeHistory[0];
            const primarySheet =
              site.sheets.find((s) => s.kind === 'inventory') ?? site.sheets[0];

            return (
              <article
                key={site.siteKey}
                className="min-w-0 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-[#0B4C6D]/60"
              >
                <div className="space-y-3">
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-bold text-slate-900">
                        {site.displayName}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {site.blockLabel}
                        {site.locationCode ? ` · ${site.locationCode}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE_STYLES[site.status]
                      }`}
                    >
                      {site.status}
                    </span>
                  </div>

                  {/* Deployment Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">BoQ Deployment</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {site.usedQtySum}/{site.totalScopeSum} ({site.completionPercent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          site.status === 'Completed' ? 'bg-emerald-600' : 'bg-[#0B4C6D]'
                        }`}
                        style={{ width: `${site.completionPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Compact Key Metrics */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-center">
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {site.sheets.length}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {site.inventoryCount} Inv · {site.certificateCount} Cert
                      </div>
                    </div>
                    <div className="border-x border-slate-200">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {site.serialCount}
                      </div>
                      <div className="text-[11px] text-slate-500">Serials</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {site.signedCount}/{site.totalSignSlots}
                      </div>
                      <div className="text-[11px] text-slate-500">Sign-offs</div>
                    </div>
                  </div>

                  {/* Latest Change Preview */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <History className="h-3 w-3 text-[#0B4C6D]" aria-hidden="true" />
                        <span>Latest Change</span>
                      </span>
                      <span className="font-mono">
                        {formatTimestamp(latestChange?.timestamp || site.lastUpdatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-700">
                      {latestChange
                        ? latestChange.summary
                        : `${site.sheets.length} active document(s) ready for field updates.`}
                    </p>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenSite(site.siteKey)}
                    className="flex-1 rounded-lg bg-[#0B4C6D] px-3 py-1.5 text-center text-xs font-semibold text-white hover:bg-[#093e59]"
                  >
                    View Data & History ({site.changeHistory.length})
                  </button>
                  {primarySheet && (
                    <button
                      type="button"
                      onClick={() => onSelectSheetAndGo(primarySheet.id, 'editor')}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {isAdmin ? 'Edit Sheet' : 'View Sheet'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Compact Table View */
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Site / GP</th>
                <th className="px-4 py-3">Block</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Deployment</th>
                <th className="px-4 py-3 text-right">Docs</th>
                <th className="px-4 py-3 text-right">Serials</th>
                <th className="px-4 py-3">Latest Change</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSites.map((site) => {
                const latestChange = site.changeHistory[0];
                return (
                  <tr key={site.siteKey} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {site.displayName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{site.blockLabel}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE_STYLES[site.status]
                        }`}
                      >
                        {site.status === 'Completed' && (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        )}
                        {site.status === 'Attention Needed' && (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{site.status}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {site.usedQtySum}/{site.totalScopeSum} ({site.completionPercent}%)
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {site.sheets.length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {site.serialCount}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-slate-600">
                      {latestChange?.summary || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenSite(site.siteKey)}
                        className="rounded-md bg-[#0B4C6D] px-3 py-1 text-xs font-semibold text-white hover:bg-[#093e59]"
                      >
                        Open Site
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
