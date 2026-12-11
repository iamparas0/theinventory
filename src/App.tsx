import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Calculator,
  ClipboardPlus,
  FileCheck2,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Upload,
} from 'lucide-react';
import { auth } from './firebase';
import { createInitialWorkbook, SHEET_TEMPLATES } from './data/seedWorkbook';
import type {
  DocumentSheet,
  EditRequest,
  EditRequestPatch,
  EditRequestType,
  ExportFormat,
  ExportOptions,
  InventoryRow,
  SiteChangeCategory,
  SiteChangeLogEntry,
  ThemePresetId,
  UserProfile,
  UserRole,
  WorkbookState,
} from './types/sheet';
import {
  auditWorkbook,
  computeSheetMetrics,
  computeTotalScopeQty,
  createBlankRow,
  filterRows,
  isAutoCalcScopeEnabled,
  makeId,
  THEME_PRESETS,
} from './utils/sheetLogic';
import {
  createSiteChangeLog,
  deriveSiteKey,
  diffSheetChanges,
  extractGpParts,
  type SiteOrganizationSummary,
} from './utils/siteOrganization';
import { getRolePermissions } from './utils/accessControl';
import {
  cancelPendingEditRequestInFirestore,
  createEditRequestInFirestore,
  deleteSheetFromFirestore,
  ensureUserProfile,
  reviewEditRequestInFirestore,
  saveSheetsAndLogsBatch,
  seedInitialWorkspaceIfEmpty,
  subscribeWorkspaceData,
  updateUserRoleInFirestore,
} from './utils/firestoreSync';
import type { ScanBucket } from './utils/serialScanner';
import { runExport } from './utils/exporters';
import { importFromFile } from './utils/importers';
import { AuthGate } from './components/AuthGate';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { InventoryTableEditor } from './components/InventoryTableEditor';
import { DocumentPreview } from './components/DocumentPreview';
import { AuditPanel } from './components/AuditPanel';
import { TemplatesGallery } from './components/TemplatesGallery';
import { ExportModal } from './components/ExportModal';
import { ReferenceModal } from './components/ReferenceModal';
import { SerialScannerForm } from './components/SerialScannerForm';
import { SiteOrganizationView } from './components/SiteOrganizationView';
import {
  EditRequestModal,
  type EditRequestModalContext,
} from './components/EditRequestModal';
import { EditRequestsPanel } from './components/EditRequestsPanel';

const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  scope: 'current',
  pageSize: 'a4',
  orientation: 'landscape',
  imageScale: 2,
  includeSignatures: true,
  includeWatermark: false,
  includeSummaryInExcel: true,
  csvDelimiter: ',',
  includeMetadataInCsv: true,
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [authInitError, setAuthInitError] = useState<string | null>(null);

  const [workbook, setWorkbook] = useState<WorkbookState>(() => createInitialWorkbook());
  const [editRequests, setEditRequests] = useState<EditRequest[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('sites');
  const [selectedSiteKey, setSelectedSiteKey] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [referenceModalOpen, setReferenceModalOpen] = useState(false);
  const [exportOptions, setExportOptions] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);

  const [requestModalContext, setRequestModalContext] =
    useState<EditRequestModalContext | null>(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'used' | 'balance' | 'shaded'>('all');
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Debounced Firestore sync refs (prevents writing on every keystroke)
  const dirtySheetsRef = useRef<Map<string, DocumentSheet>>(new Map());
  const pendingLogsRef = useRef<SiteChangeLogEntry[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const seededOnceRef = useRef(false);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setEditRequests([]);
        setTeamUsers([]);
        setAuthInitError(null);
        setAuthReady(true);
        setWorkspaceLoading(false);
        return;
      }

      setWorkspaceLoading(true);
      setAuthInitError(null);
      try {
        const profile = await ensureUserProfile(fbUser);
        setCurrentUser(profile);
      } catch (err) {
        setAuthInitError(
          err instanceof Error ? err.message : 'Unable to load user profile.'
        );
      } finally {
        setAuthReady(true);
        setWorkspaceLoading(false);
      }
    });
    return unsub;
  }, []);

  // 2. Real-time Firestore workspace sync (strictly gated on verified user)
  useEffect(() => {
    if (!authReady || !currentUser) return;

    const isAdmin = currentUser.role === 'admin';
    let initialSheetsHandled = false;

    const unsub = subscribeWorkspaceData({
      uid: currentUser.uid,
      isAdmin,
      onSheets: (remoteSheets) => {
        if (remoteSheets.length === 0) {
          if (isAdmin && !initialSheetsHandled && !seededOnceRef.current) {
            initialSheetsHandled = true;
            seededOnceRef.current = true;
            const seed = createInitialWorkbook();
            setWorkbook(seed);
            void seedInitialWorkspaceIfEmpty(
              seed.sheets,
              seed.changeLogs ?? [],
              currentUser
            );
          }
          return;
        }
        initialSheetsHandled = true;
        setWorkbook((prev) => {
          const hasActive = remoteSheets.some((s) => s.id === prev.activeSheetId);
          return {
            ...prev,
            activeSheetId: hasActive ? prev.activeSheetId : remoteSheets[0].id,
            sheets: remoteSheets,
          };
        });
      },
      onChangeLogs: (remoteLogs) => {
        setWorkbook((prev) => ({
          ...prev,
          changeLogs: remoteLogs,
        }));
      },
      onEditRequests: setEditRequests,
      onUsers: isAdmin ? setTeamUsers : undefined,
    });

    return () => {
      unsub();
    };
  }, [authReady, currentUser]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
    };
  }, []);

  const permissions = useMemo(
    () => getRolePermissions(currentUser?.role ?? 'user'),
    [currentUser?.role]
  );
  const isViewOnly = !permissions.canEditSheets;

  const activeSheet = useMemo(
    () =>
      workbook.sheets.find((s) => s.id === workbook.activeSheetId) ?? workbook.sheets[0],
    [workbook]
  );

  const metrics = useMemo(() => computeSheetMetrics(activeSheet), [activeSheet]);
  const allIssues = useMemo(() => auditWorkbook(workbook.sheets), [workbook.sheets]);
  const pendingRequestCount = useMemo(
    () => editRequests.filter((r) => r.status === 'pending').length,
    [editRequests]
  );

  const autoScopeEnabled = isAutoCalcScopeEnabled(activeSheet);

  const visibleRows = useMemo(
    () =>
      filterRows(
        activeSheet.rows,
        searchQuery,
        filterMode,
        !autoScopeEnabled && activeSheet.autoCalcBalance
      ),
    [activeSheet.rows, activeSheet.autoCalcBalance, autoScopeEnabled, searchQuery, filterMode]
  );

  const showNotice = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setNotice({ text, tone });
  }, []);

  const flushDirtyChanges = useCallback(
    async (actor: UserProfile) => {
      if (actor.role !== 'admin') return;
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      const sheetsToSave = Array.from(dirtySheetsRef.current.values());
      const logsToSave = [...pendingLogsRef.current];
      dirtySheetsRef.current.clear();
      pendingLogsRef.current = [];
      if (sheetsToSave.length === 0 && logsToSave.length === 0) return;

      await saveSheetsAndLogsBatch({
        sheets: sheetsToSave,
        logs: logsToSave,
        actor,
      });
    },
    []
  );

  const scheduleDebouncedPersist = useCallback(
    (sheets: DocumentSheet[], logs: SiteChangeLogEntry[], immediate = false) => {
      if (!currentUser || currentUser.role !== 'admin') return;
      for (const s of sheets) {
        dirtySheetsRef.current.set(s.id, s);
      }
      if (logs.length > 0) {
        pendingLogsRef.current.push(...logs);
      }

      if (immediate) {
        void flushDirtyChanges(currentUser);
        return;
      }

      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
      flushTimerRef.current = window.setTimeout(() => {
        void flushDirtyChanges(currentUser);
      }, 1200);
    },
    [currentUser, flushDirtyChanges]
  );

  const updateActiveSheet = (
    updater: (prev: DocumentSheet) => DocumentSheet,
    explicitCategory?: SiteChangeCategory
  ) => {
    if (!permissions.canEditSheets) {
      showNotice(
        'View-only access: Submit an Edit Request for Admin approval.',
        'error'
      );
      return;
    }

    setWorkbook((prev) => {
      const current = prev.sheets.find((s) => s.id === activeSheet.id) ?? prev.sheets[0];
      const nextRaw = updater(current);
      const nextSheet: DocumentSheet = {
        ...nextRaw,
        updatedAt:
          nextRaw.updatedAt !== current.updatedAt
            ? nextRaw.updatedAt
            : new Date().toISOString(),
      };
      const diffs = diffSheetChanges(current, nextSheet, explicitCategory);
      scheduleDebouncedPersist([nextSheet], diffs, explicitCategory === 'serial-scanned');
      return {
        ...prev,
        sheets: prev.sheets.map((s) => (s.id === current.id ? nextSheet : s)),
        changeLogs:
          diffs.length > 0
            ? [...diffs, ...(prev.changeLogs ?? [])].slice(0, 250)
            : (prev.changeLogs ?? []),
      };
    });
  };

  const handleSelectTab = (tab: WorkspaceTab) => {
    if (tab === 'sites' && activeTab === 'sites') {
      setSelectedSiteKey(null);
    }
    setActiveTab(tab);
  };

  const handleSelectSheet = (sheetId: string) => {
    setWorkbook((prev) => ({ ...prev, activeSheetId: sheetId }));
    setHighlightedRowId(null);
    if (activeTab === 'sites') {
      setActiveTab('editor');
    }
  };

  const handleSelectSheetAndGo = (
    sheetId: string,
    targetTab: WorkspaceTab,
    rowId?: string
  ) => {
    setWorkbook((prev) => ({ ...prev, activeSheetId: sheetId }));
    setSearchQuery('');
    setFilterMode('all');
    setHighlightedRowId(rowId ?? null);
    setActiveTab(targetTab);
  };

  const handleDuplicateSheet = (sheetId: string) => {
    if (!permissions.canImportOrCreateSheets) return;
    const src = workbook.sheets.find((s) => s.id === sheetId);
    if (!src) return;
    const now = new Date().toISOString();
    const cloned: DocumentSheet = {
      ...src,
      id: makeId('sheet'),
      name: `${src.name} (Copy)`,
      rows: src.rows.map((r) => ({
        ...r,
        id: makeId('row'),
        usedSubComponents: r.usedSubComponents.map((sub) => ({
          ...sub,
          id: makeId('sub'),
        })),
      })),
      updatedAt: now,
    };
    const log = createSiteChangeLog({
      sheet: cloned,
      category: 'sheet-created',
      summary: `Duplicated sheet "${cloned.name}" from "${src.name}"`,
      detail: cloned.metadata.documentRef || undefined,
      timestamp: now,
    });
    setWorkbook((prev) => ({
      activeSheetId: cloned.id,
      sheets: [...prev.sheets, cloned],
      changeLogs: [log, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist([cloned], [log], true);
    showNotice(`Duplicated "${src.name}".`);
  };

  const handleDeleteSheet = (sheetId: string) => {
    if (!permissions.canImportOrCreateSheets || !currentUser) return;
    if (workbook.sheets.length <= 1) return;
    const target = workbook.sheets.find((s) => s.id === sheetId);
    const log = target
      ? createSiteChangeLog({
          sheet: target,
          category: 'sheet-deleted',
          summary: `Removed sheet "${target.name}" from workbook`,
          detail: target.metadata.documentRef || undefined,
        })
      : null;

    setWorkbook((prev) => {
      const remaining = prev.sheets.filter((s) => s.id !== sheetId);
      const nextActive =
        prev.activeSheetId === sheetId ? remaining[0].id : prev.activeSheetId;
      return {
        activeSheetId: nextActive,
        sheets: remaining,
        changeLogs: log
          ? [log, ...(prev.changeLogs ?? [])].slice(0, 250)
          : (prev.changeLogs ?? []),
      };
    });
    void deleteSheetFromFirestore({ sheetId, log, actor: currentUser });
    showNotice('Sheet removed from workbook.');
  };

  const handleRenameSheet = (sheetId: string, newName: string) => {
    if (!permissions.canEditSheets) return;
    const prevSheet = workbook.sheets.find((s) => s.id === sheetId);
    if (!prevSheet || prevSheet.name === newName) return;
    const now = new Date().toISOString();
    const nextSheet: DocumentSheet = { ...prevSheet, name: newName, updatedAt: now };
    const log = createSiteChangeLog({
      sheet: nextSheet,
      category: 'sheet-updated',
      summary: `Renamed sheet: "${prevSheet.name}" → "${newName}"`,
      timestamp: now,
    });

    setWorkbook((prev) => ({
      ...prev,
      sheets: prev.sheets.map((s) => (s.id === sheetId ? nextSheet : s)),
      changeLogs: [log, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist([nextSheet], [log], true);
  };

  const handleImportFile = async (file: File) => {
    if (!permissions.canImportOrCreateSheets) return;
    try {
      const result = await importFromFile(file);
      const logs: SiteChangeLogEntry[] = result.sheets.map((s) =>
        createSiteChangeLog({
          sheet: s,
          category: 'import',
          summary: `Imported "${s.name}" from ${file.name}`,
          detail: `${s.rows.length} rows`,
          timestamp: s.updatedAt,
        })
      );
      setWorkbook((prev) => ({
        activeSheetId: result.sheets[0].id,
        sheets: [...prev.sheets, ...result.sheets],
        changeLogs: [...logs, ...(prev.changeLogs ?? [])].slice(0, 250),
      }));
      scheduleDebouncedPersist(result.sheets, logs, true);
      setActiveTab('editor');
      showNotice(result.summary);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to import file.',
        'error'
      );
    }
  };

  const handleCreateFromTemplate = (sheet: DocumentSheet) => {
    if (!permissions.canImportOrCreateSheets) return;
    const log = createSiteChangeLog({
      sheet,
      category: 'sheet-created',
      summary: `Created "${sheet.name}" (${sheet.kind === 'certificate' ? 'Certificate' : 'Inventory Sheet'})`,
      detail: sheet.metadata.documentRef || undefined,
      timestamp: sheet.updatedAt,
    });
    setWorkbook((prev) => ({
      activeSheetId: sheet.id,
      sheets: [...prev.sheets, sheet],
      changeLogs: [log, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist([sheet], [log], true);
    setActiveTab('editor');
    showNotice(`Created "${sheet.name}".`);
  };

  const handleBatchCreateSheets = (newSheets: DocumentSheet[]) => {
    if (!permissions.canImportOrCreateSheets || newSheets.length === 0) return;
    const logs: SiteChangeLogEntry[] = newSheets.map((s) =>
      createSiteChangeLog({
        sheet: s,
        category: 'sheet-created',
        summary: `Batch generated "${s.name}"`,
        detail: s.metadata.documentRef || undefined,
        timestamp: s.updatedAt,
      })
    );
    setWorkbook((prev) => ({
      activeSheetId: newSheets[0].id,
      sheets: [...prev.sheets, ...newSheets],
      changeLogs: [...logs, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist(newSheets, logs, true);
    setActiveTab('editor');
    showNotice(`Generated ${newSheets.length} sheets from batch GP list.`);
  };

  const handleCreateSite = (params: {
    gpName: string;
    gpCode: string;
    blockLabel: string;
    locationCode: string;
    includeInventory: boolean;
    includeCertificate: boolean;
  }) => {
    if (!permissions.canCreateOrDeleteSites) return;
    const upperName = params.gpName.toUpperCase();
    const gpLabel = params.gpCode
      ? `GP - ${upperName} (${params.gpCode})`
      : `GP - ${upperName}`;
    const displayLabel = params.gpCode ? `${upperName} (${params.gpCode})` : upperName;
    const now = new Date().toISOString();
    const createdSheets: DocumentSheet[] = [];

    if (params.includeInventory) {
      const inv = SHEET_TEMPLATES[0].create(`${displayLabel} GP`);
      inv.metadata = {
        ...inv.metadata,
        blockLabel: params.blockLabel,
        gpLabel,
        locationCode: params.locationCode,
        documentRef: `BN-P3/${params.gpCode || Math.floor(100000 + Math.random() * 900000)}`,
      };
      inv.rows = inv.rows.map((r) => ({
        ...r,
        usedQty: r.totalScope ? '0' : '',
        balanceQty: r.totalScope || '',
        usedMakeModel: '',
        balanceMakeModel: '',
      }));
      inv.updatedAt = now;
      createdSheets.push(inv);
    }

    if (params.includeCertificate) {
      const cert = SHEET_TEMPLATES[1].create(`${upperName} SAT Certificate`);
      cert.metadata = {
        ...cert.metadata,
        blockLabel: params.blockLabel,
        gpLabel,
        locationCode: params.locationCode,
        documentRef: `SAT-CERT/2026/${params.gpCode || Math.floor(1000 + Math.random() * 9000)}`,
      };
      cert.rows = cert.rows.map((r) => ({
        ...r,
        usedQty: '0',
        balanceQty: r.totalScope || '1',
        usedSerialNumber: '',
        balanceMakeModel: 'PENDING',
        balanceSerialNumber: '',
        remark: 'Pending',
        usedSubComponents: r.usedSubComponents.map((sub) => ({ ...sub, serialNumber: '' })),
      }));
      cert.leftSignatory = { ...cert.leftSignatory, name: '', signatureDataUrl: '', date: '' };
      cert.rightSignatory = { ...cert.rightSignatory, name: '', signatureDataUrl: '', date: '' };
      cert.updatedAt = now;
      createdSheets.push(cert);
    }

    if (createdSheets.length === 0) return;

    const logs = createdSheets.map((s) =>
      createSiteChangeLog({
        sheet: s,
        category: 'site-created',
        summary: `Registered site & created "${s.name}"`,
        detail: `${params.blockLabel} · ${s.metadata.documentRef || ''}`,
        timestamp: now,
      })
    );

    const newSiteKey = deriveSiteKey(createdSheets[0]);
    setWorkbook((prev) => ({
      activeSheetId: createdSheets[0].id,
      sheets: [...prev.sheets, ...createdSheets],
      changeLogs: [...logs, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist(createdSheets, logs, true);
    setSelectedSiteKey(newSiteKey);
    showNotice(`Created site ${displayLabel} with ${createdSheets.length} document(s).`);
  };

  const handleAddSheetToSite = (
    site: SiteOrganizationSummary,
    docType: 'inventory' | 'sat-certificate' | 'handover-certificate'
  ) => {
    if (!permissions.canCreateOrDeleteSites) return;
    const now = new Date().toISOString();
    const tplIndex =
      docType === 'inventory' ? 0 : docType === 'sat-certificate' ? 1 : 2;
    const suffix =
      docType === 'inventory'
        ? 'Inventory Sheet'
        : docType === 'sat-certificate'
          ? 'SAT Certificate'
          : 'Handover Certificate';

    const newSheet = SHEET_TEMPLATES[tplIndex].create(`${site.displayName} ${suffix}`);
    newSheet.metadata = {
      ...newSheet.metadata,
      blockLabel: site.blockLabel,
      gpLabel: site.gpLabel,
      locationCode: site.locationCode,
      documentRef:
        docType === 'inventory'
          ? `BN-P3/${site.gpCode || Math.floor(100000 + Math.random() * 900000)}`
          : docType === 'sat-certificate'
            ? `SAT-CERT/2026/${site.gpCode || Math.floor(1000 + Math.random() * 9000)}`
            : `HOC/2026/${site.gpCode || Math.floor(1000 + Math.random() * 9000)}`,
    };
    if (docType === 'inventory') {
      newSheet.rows = newSheet.rows.map((r) => ({
        ...r,
        usedQty: r.totalScope ? '0' : '',
        balanceQty: r.totalScope || '',
        usedMakeModel: '',
        balanceMakeModel: '',
      }));
    }
    if (docType === 'sat-certificate') {
      newSheet.rows = newSheet.rows.map((r) => ({
        ...r,
        usedQty: '0',
        balanceQty: r.totalScope || '1',
        usedSerialNumber: '',
        balanceMakeModel: 'PENDING',
        balanceSerialNumber: '',
        remark: 'Pending',
        usedSubComponents: r.usedSubComponents.map((sub) => ({ ...sub, serialNumber: '' })),
      }));
      newSheet.leftSignatory = { ...newSheet.leftSignatory, name: '', signatureDataUrl: '', date: '' };
      newSheet.rightSignatory = { ...newSheet.rightSignatory, name: '', signatureDataUrl: '', date: '' };
    }
    newSheet.updatedAt = now;

    const log = createSiteChangeLog({
      sheet: newSheet,
      siteKey: site.siteKey,
      siteLabel: site.displayName,
      category: 'sheet-created',
      summary: `Added ${suffix} ("${newSheet.name}") to ${site.displayName}`,
      detail: newSheet.metadata.documentRef || undefined,
      timestamp: now,
    });

    setWorkbook((prev) => ({
      activeSheetId: newSheet.id,
      sheets: [...prev.sheets, newSheet],
      changeLogs: [log, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist([newSheet], [log], true);
    showNotice(`Added ${suffix} to ${site.displayName}.`);
  };

  const handleAddSiteNote = (siteKey: string, siteLabel: string, note: string) => {
    if (!permissions.canEditSheets) return;
    const log = createSiteChangeLog({
      siteKey,
      siteLabel,
      category: 'note',
      summary: note,
      detail: `Manual site log · ${siteLabel}`,
    });
    setWorkbook((prev) => ({
      ...prev,
      changeLogs: [log, ...(prev.changeLogs ?? [])].slice(0, 250),
    }));
    scheduleDebouncedPersist([], [log], true);
    showNotice(`Logged site note for ${siteLabel}.`);
  };

  const handleAddRow = () => {
    if (!permissions.canEditSheets) return;
    const nextSr = String(activeSheet.rows.length + 1);
    updateActiveSheet((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rows: [...prev.rows, createBlankRow(nextSr)],
    }));
  };

  const handleExportFormats = async (formats: ExportFormat[]) => {
    try {
      for (const fmt of formats) {
        await runExport(fmt, activeSheet, workbook, exportOptions);
      }
      showNotice(
        `Exported ${formats.map((f) => f.toUpperCase()).join(', ')} successfully.`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Export failed.',
        'error'
      );
    }
  };

  const handleQuickExport = async (fmt: ExportFormat) => {
    await handleExportFormats([fmt]);
  };

  const handleJumpToRow = (sheetId: string, rowId?: string) => {
    handleSelectSheetAndGo(sheetId, 'editor', rowId);
  };

  const handleResetDemo = () => {
    if (!permissions.canCreateOrDeleteSites) return;
    const fresh = createInitialWorkbook();
    setWorkbook(fresh);
    scheduleDebouncedPersist(fresh.sheets, fresh.changeLogs ?? [], true);
    setSelectedSiteKey(null);
    setSearchQuery('');
    setFilterMode('all');
    setHighlightedRowId(null);
    showNotice('Restored default multi-site BharatNet GP workbook.');
  };

  // ==================== EDIT REQUEST HANDLERS ====================
  const handleSubmitModalRequest = async (payload: {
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
  }) => {
    if (!currentUser) return;
    setSubmittingRequest(true);
    try {
      await createEditRequestInFirestore({
        ...payload,
        requester: currentUser,
      });
      setRequestModalContext(null);
      showNotice('Edit request submitted for Admin approval.');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to submit edit request.',
        'error'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleSubmitSerialEditRequest = async (params: {
    sheet: DocumentSheet;
    row: InventoryRow;
    bucket: ScanBucket;
    serial: string;
    subComponentId?: string;
    subComponentLabel?: string;
    makeModel?: string;
    moveFromBalance: boolean;
    reason: string;
  }) => {
    if (!currentUser) return;
    const parts = extractGpParts(params.sheet.metadata.gpLabel, params.sheet.name);
    const siteKey = deriveSiteKey(params.sheet);
    const proposedPatch: EditRequestPatch = {
      moveFromBalanceIfPresent: String(params.moveFromBalance),
    };
    const previousSnapshot: EditRequestPatch = {};

    if (params.bucket === 'balance') {
      proposedPatch.balanceSerialNumber = params.serial;
      previousSnapshot.balanceSerialNumber = params.row.balanceSerialNumber;
      if (params.makeModel) proposedPatch.balanceMakeModel = params.makeModel;
    } else if (params.subComponentId) {
      const existingSub = params.row.usedSubComponents.find(
        (s) => s.id === params.subComponentId
      );
      proposedPatch.subComponentId = params.subComponentId;
      proposedPatch.subComponentLabel =
        params.subComponentLabel || existingSub?.componentLabel || 'COMPONENT';
      proposedPatch.subComponentSerial = params.serial;
      previousSnapshot.subComponentLabel = proposedPatch.subComponentLabel;
      previousSnapshot.subComponentSerial = existingSub?.serialNumber ?? '';
      if (params.makeModel) proposedPatch.usedMakeModel = params.makeModel;
    } else {
      proposedPatch.usedSerialNumber = params.serial;
      previousSnapshot.usedSerialNumber = params.row.usedSerialNumber;
      if (params.makeModel) proposedPatch.usedMakeModel = params.makeModel;
    }

    await createEditRequestInFirestore({
      siteKey,
      siteLabel: parts.displayName,
      sheet: params.sheet,
      requestType: 'serial-scan',
      rowId: params.row.id,
      srNo: params.row.srNo,
      itemDescription: params.row.description,
      proposedPatch,
      previousSnapshot,
      reason: params.reason,
      requester: currentUser,
    });
    showNotice(`Submitted serial scan request (${params.serial}) for Admin approval.`);
  };

  const handleRequestSiteNote = async (
    siteKey: string,
    siteLabel: string,
    primarySheet: DocumentSheet,
    note: string
  ) => {
    if (!currentUser) return;
    await createEditRequestInFirestore({
      siteKey,
      siteLabel,
      sheet: primarySheet,
      requestType: 'site-note',
      rowId: '',
      srNo: '',
      itemDescription: `Field Note · ${siteLabel}`,
      proposedPatch: { noteText: note },
      previousSnapshot: {},
      reason: note,
      requester: currentUser,
    });
    showNotice(`Submitted field note request for ${siteLabel}.`);
  };

  const handleReviewRequest = async (
    request: EditRequest,
    decision: 'approved' | 'rejected',
    reviewNote: string
  ) => {
    if (!currentUser || !permissions.canApproveEditRequests) return;
    const targetSheet = workbook.sheets.find((s) => s.id === request.sheetId);
    await reviewEditRequestInFirestore({
      request,
      decision,
      reviewNote,
      targetSheet,
      reviewer: currentUser,
    });
    showNotice(
      decision === 'approved'
        ? `Approved and applied ${request.requestedByName}'s request.`
        : `Rejected ${request.requestedByName}'s request.`
    );
  };

  const handleWithdrawRequest = async (requestId: string) => {
    await cancelPendingEditRequestInFirestore(requestId);
    showNotice('Withdrew pending edit request.');
  };

  const handleUpdateUserRole = async (
    targetUid: string,
    targetEmail: string,
    nextRole: UserRole
  ) => {
    if (!currentUser || !permissions.canManageRoles) return;
    try {
      await updateUserRoleInFirestore({
        targetUid,
        targetEmail,
        nextRole,
        actor: currentUser,
      });
      showNotice(
        `Updated ${targetEmail} to ${nextRole === 'admin' ? 'Admin' : 'View-Only User'}.`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to update user role.',
        'error'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // ==================== AUTH GATE RENDERING ====================
  if (!authReady || workspaceLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-700">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-5 text-center shadow-sm">
          <div className="font-display text-sm font-bold text-slate-900">
            InfraSheet Studio
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Verifying workspace access and syncing sheets...
          </p>
        </div>
      </div>
    );
  }

  if (authInitError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-sm space-y-3">
          <h1 className="font-display text-base font-bold text-red-700">
            Authentication Sync Error
          </h1>
          <p className="text-xs text-slate-600">{authInitError}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg bg-[#0B4C6D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093e59]"
          >
            Sign Out & Retry
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthGate />;
  }

  // ==================== MAIN AUTHENTICATED WORKSPACE ====================
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenExport={() => setExportModalOpen(true)}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        issueCount={allIssues.length}
        pendingRequestCount={pendingRequestCount}
        currentUser={currentUser}
        onSignOut={handleSignOut}
      />

      {/* Mobile Tab Switcher */}
      <div className="no-print flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
        {(
          [
            { id: 'sites', label: 'Sites' },
            { id: 'editor', label: 'Editor' },
            { id: 'preview', label: 'Preview' },
            { id: 'scanner', label: 'Scan' },
            { id: 'audit', label: `Audit (${allIssues.length})` },
            {
              id: 'requests',
              label: pendingRequestCount > 0 ? `Requests (${pendingRequestCount})` : 'Requests',
            },
            { id: 'templates', label: 'Templates' },
          ] as Array<{ id: WorkspaceTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectTab(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#0B4C6D] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-1 min-h-0">
        <Sidebar
          sheets={workbook.sheets}
          activeSheetId={activeSheet.id}
          mobileOpen={mobileMenuOpen}
          readOnly={isViewOnly}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSelectSheet={handleSelectSheet}
          onCreateNewSheet={() => setActiveTab('templates')}
          onDuplicateSheet={handleDuplicateSheet}
          onDeleteSheet={handleDeleteSheet}
          onRenameSheet={handleRenameSheet}
          onImportFile={handleImportFile}
          onOpenReference={() => setReferenceModalOpen(true)}
        />

        <main className="min-w-0 flex-1 p-4 lg:p-6 space-y-5">
          {/* Status Toast Banner */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className={`no-print flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-medium ${
                notice.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-sky-200 bg-sky-50 text-sky-900'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="ml-4 text-xs underline opacity-80 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Contextual Header + 4-Column KPI Strip (shown for sheet-scoped tabs) */}
          {activeTab !== 'sites' && activeTab !== 'requests' && (
            <div className="no-print space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{activeSheet.kind === 'certificate' ? 'Certificate' : 'Inventory Sheet'}</span>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono">{activeSheet.metadata.documentRef || 'Unnumbered'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeSheet.metadata.gpLabel}</span>
                    {isViewOnly && (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>View-Only</span>
                      </span>
                    )}
                  </div>
                  <h1 className="mt-0.5 truncate font-display text-xl font-bold text-slate-900">
                    {activeSheet.name}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {permissions.canImportOrCreateSheets && (
                    <>
                      <input
                        ref={importInputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv,.json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleImportFile(file);
                            e.target.value = '';
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Import Excel</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTab(activeTab === 'scanner' ? 'editor' : 'scanner')
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      activeTab === 'scanner'
                        ? 'border-[#0B4C6D] bg-[#D6EEF8] text-[#0B4C6D]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeTab === 'scanner' ? 'Back to Editor' : 'Scan Serials'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTab(activeTab === 'preview' ? 'editor' : 'preview')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeTab === 'preview' ? 'Back to Editor' : 'Print Preview'}</span>
                  </button>
                  {isViewOnly ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRequestModalContext({
                          sheet: activeSheet,
                          requestType: activeSheet.rows[0] ? 'row-edit' : 'add-row',
                          row: activeSheet.rows[0],
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#093e59] whitespace-nowrap"
                    >
                      <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Raise Edit Request</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset Default</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-500">Total Scope Qty</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {metrics.totalScopeSum}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {autoScopeEnabled ? 'Used + Bal' : 'Manual'} · {metrics.totalItems} items
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-500">Used / Deployed Qty</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
                      {metrics.usedQtySum}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {metrics.completionPercent}% utilized
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-500">Balance Quantity</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-bold text-amber-700 tabular-nums">
                      {metrics.balanceQtySum}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {metrics.totalScopeSum > 0
                        ? `${Math.round((metrics.balanceQtySum / metrics.totalScopeSum) * 100)}% pending`
                        : '0% pending'}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-500">Serials & Sign-off</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {metrics.serialCount}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      serials · {metrics.signedCount}/2 signed
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Active Workspace View */}
          {activeTab === 'editor' && (
            <div className="space-y-4">
              {/* Sheet Editor Controls Bar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-48">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter rows or serial..."
                      aria-label="Filter sheet rows"
                      className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'used', label: 'Used > 0' },
                        { id: 'balance', label: 'Balance > 0' },
                        { id: 'shaded', label: 'Highlighted' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilterMode(f.id)}
                        className={`rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          filterMode === f.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isViewOnly ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <Palette className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <select
                        aria-label="Sheet color theme"
                        value={activeSheet.themeId}
                        onChange={(e) =>
                          updateActiveSheet((prev) => ({
                            ...prev,
                            themeId: e.target.value as ThemePresetId,
                          }))
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                      >
                        {Object.values(THEME_PRESETS).map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      aria-label="Document type"
                      value={activeSheet.kind}
                      onChange={(e) =>
                        updateActiveSheet((prev) => ({
                          ...prev,
                          kind: e.target.value as 'inventory' | 'certificate',
                        }))
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      <option value="inventory">Inventory</option>
                      <option value="certificate">Certificate</option>
                    </select>

                    <label
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                      title="Automatically compute Total Scope = Used Qty + Balance Qty"
                    >
                      <Calculator className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <input
                        type="checkbox"
                        checked={autoScopeEnabled}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateActiveSheet((prev) => ({
                            ...prev,
                            autoCalcScope: checked,
                            autoCalcBalance: false,
                            rows: checked
                              ? prev.rows.map((r) => ({
                                  ...r,
                                  totalScope: computeTotalScopeQty(r.usedQty, r.balanceQty),
                                }))
                              : prev.rows,
                          }));
                        }}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                      />
                      <span>Auto Scope (Used + Bal)</span>
                    </label>

                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Row</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setRequestModalContext({
                        sheet: activeSheet,
                        requestType: 'add-row',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#0B4C6D]/30 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-[#0B4C6D] hover:bg-sky-100 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Request New Row</span>
                  </button>
                )}
              </div>

              <InventoryTableEditor
                sheet={activeSheet}
                visibleRows={visibleRows}
                highlightedRowId={highlightedRowId}
                readOnly={isViewOnly}
                onUpdateSheet={updateActiveSheet}
                onAddRow={handleAddRow}
                onRequestRowEdit={(row) =>
                  setRequestModalContext({
                    sheet: activeSheet,
                    requestType: 'row-edit',
                    row,
                  })
                }
                onRequestAddRow={() =>
                  setRequestModalContext({
                    sheet: activeSheet,
                    requestType: 'add-row',
                  })
                }
              />
            </div>
          )}

          {activeTab === 'sites' && (
            <SiteOrganizationView
              workbook={workbook}
              issues={allIssues}
              userRole={currentUser.role}
              selectedSiteKey={selectedSiteKey}
              onSelectSiteKey={setSelectedSiteKey}
              onSelectSheetAndGo={handleSelectSheetAndGo}
              onCreateSite={handleCreateSite}
              onAddSheetToSite={handleAddSheetToSite}
              onAddSiteNote={handleAddSiteNote}
              onRequestSiteNote={handleRequestSiteNote}
            />
          )}

          {activeTab === 'preview' && (
            <DocumentPreview
              sheet={activeSheet}
              exportOptions={exportOptions}
              readOnly={isViewOnly}
              onQuickExport={handleQuickExport}
              onToggleWatermark={(enabled) => {
                if (!permissions.canEditSheets) return;
                updateActiveSheet((prev) => ({ ...prev, showWatermark: enabled }));
              }}
              onWatermarkTextChange={(text) => {
                if (!permissions.canEditSheets) return;
                updateActiveSheet((prev) => ({ ...prev, watermarkText: text }));
              }}
            />
          )}

          {activeTab === 'scanner' && (
            <SerialScannerForm
              sheet={activeSheet}
              sheets={workbook.sheets}
              userRole={currentUser.role}
              onSelectSheet={handleSelectSheet}
              onUpdateSheet={(updater) => updateActiveSheet(updater, 'serial-scanned')}
              onSubmitSerialEditRequest={handleSubmitSerialEditRequest}
              onJumpToEditor={handleJumpToRow}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'audit' && (
            <AuditPanel sheets={workbook.sheets} onJumpToRow={handleJumpToRow} />
          )}

          {activeTab === 'requests' && (
            <EditRequestsPanel
              currentUser={currentUser}
              sheets={workbook.sheets}
              requests={editRequests}
              teamUsers={teamUsers}
              onOpenNewRequest={() =>
                setRequestModalContext({
                  sheet: activeSheet,
                  requestType: activeSheet.rows[0] ? 'row-edit' : 'add-row',
                  row: activeSheet.rows[0],
                })
              }
              onReviewRequest={handleReviewRequest}
              onWithdrawRequest={handleWithdrawRequest}
              onUpdateUserRole={handleUpdateUserRole}
            />
          )}

          {activeTab === 'templates' && (
            <TemplatesGallery
              readOnly={isViewOnly}
              onCreateFromTemplate={handleCreateFromTemplate}
              onBatchCreateSheets={handleBatchCreateSheets}
            />
          )}
        </main>
      </div>

      <EditRequestModal
        context={requestModalContext}
        submitting={submittingRequest}
        onClose={() => setRequestModalContext(null)}
        onSubmit={handleSubmitModalRequest}
      />

      <ExportModal
        open={exportModalOpen}
        activeSheet={activeSheet}
        workbook={workbook}
        options={exportOptions}
        onChangeOptions={setExportOptions}
        onExportFormats={handleExportFormats}
        onClose={() => setExportModalOpen(false)}
      />

      <ReferenceModal
        open={referenceModalOpen}
        onClose={() => setReferenceModalOpen(false)}
      />
    </div>
  );
}
