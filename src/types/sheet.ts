export type SheetKind = 'inventory' | 'certificate';

export type ThemePresetId = 'bharatnet-teal' | 'executive-navy' | 'emerald-audit' | 'slate-mono';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  headerBg: string;
  headerText: string;
  subHeaderBg: string;
  subHeaderText: string;
  shadedRowBg: string;
  borderColor: string;
}

export interface SubComponentEntry {
  id: string;
  makeAndModel: string;
  componentLabel: string;
  serialNumber: string;
}

export interface InventoryRow {
  id: string;
  srNo: string;
  description: string;
  unit: string;
  totalScope: string;
  usedQty: string;
  usedMakeModel: string;
  usedSerialNumber: string;
  usedSubComponents: SubComponentEntry[];
  balanceQty: string;
  balanceMakeModel: string;
  balanceSerialNumber: string;
  remark: string;
  shaded?: boolean;
}

export interface RepresentativeSignatory {
  roleTitle: string;
  name: string;
  signatureDataUrl: string;
  date: string;
  designation?: string;
}

export interface SheetMetadata {
  blockLabel: string;
  gpLabel: string;
  documentRef: string;
  locationCode: string;
  certificateStatement?: string;
}

export interface SheetColumnLabels {
  srNo: string;
  description: string;
  unit: string;
  totalScope: string;
  usedGroupTitle: string;
  usedQty: string;
  usedMakeModel: string;
  usedSerialNumber: string;
  balanceGroupTitle: string;
  balanceQty: string;
  balanceMakeModel: string;
  balanceSerialNumber: string;
  remark: string;
}

export interface DocumentSheet {
  id: string;
  name: string;
  kind: SheetKind;
  bannerTitle: string;
  themeId: ThemePresetId;
  autoCalcScope?: boolean;
  autoCalcBalance: boolean;
  showWatermark: boolean;
  watermarkText: string;
  metadata: SheetMetadata;
  columnLabels: SheetColumnLabels;
  rows: InventoryRow[];
  leftSignatory: RepresentativeSignatory;
  rightSignatory: RepresentativeSignatory;
  updatedAt: string;
}

export type SiteChangeCategory =
  | 'site-created'
  | 'sheet-created'
  | 'sheet-updated'
  | 'cell-edited'
  | 'serial-scanned'
  | 'signature-updated'
  | 'import'
  | 'sheet-deleted'
  | 'note';

export interface SiteChangeLogEntry {
  id: string;
  siteKey: string;
  siteLabel: string;
  sheetId?: string;
  sheetName?: string;
  category: SiteChangeCategory;
  summary: string;
  detail?: string;
  timestamp: string;
}

export interface WorkbookState {
  activeSheetId: string;
  sheets: DocumentSheet[];
  changeLogs?: SiteChangeLogEntry[];
}

export interface SheetSummaryMetrics {
  totalItems: number;
  totalScopeSum: number;
  usedQtySum: number;
  balanceQtySum: number;
  completionPercent: number;
  serialCount: number;
  signedCount: number;
}

export interface AuditIssue {
  id: string;
  sheetId: string;
  sheetName: string;
  rowId?: string;
  srNo?: string;
  severity: 'error' | 'warning';
  category: 'duplicate-serial' | 'qty-mismatch' | 'missing-serial' | 'unsigned';
  message: string;
}

export interface SerialIndexEntry {
  serial: string;
  sheetId: string;
  sheetName: string;
  rowId: string;
  srNo: string;
  description: string;
  bucket: 'used' | 'balance';
  makeModel: string;
  componentLabel?: string;
}

export type ExportFormat = 'xlsx' | 'pdf' | 'png' | 'jpeg' | 'svg' | 'csv' | 'html' | 'json';

export interface ExportOptions {
  scope: 'current' | 'workbook';
  pageSize: 'a4' | 'letter' | 'a3';
  orientation: 'landscape' | 'portrait';
  imageScale: 1 | 2 | 3;
  includeSignatures: boolean;
  includeWatermark: boolean;
  includeSummaryInExcel: boolean;
  csvDelimiter: ',' | ';' | '\t';
  includeMetadataInCsv: boolean;
}

export type UserRole = 'admin' | 'user';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export type EditRequestType =
  | 'row-edit'
  | 'add-row'
  | 'serial-scan'
  | 'site-note'
  | 'sheet-meta';

export type EditRequestStatus = 'pending' | 'approved' | 'rejected';

export interface EditRequestPatch {
  usedQty?: string;
  balanceQty?: string;
  usedMakeModel?: string;
  usedSerialNumber?: string;
  balanceMakeModel?: string;
  balanceSerialNumber?: string;
  remark?: string;
  description?: string;
  unit?: string;
  srNo?: string;
  subComponentId?: string;
  subComponentLabel?: string;
  subComponentSerial?: string;
  noteText?: string;
  blockLabel?: string;
  gpLabel?: string;
  documentRef?: string;
  moveFromBalanceIfPresent?: string;
}

export interface EditRequest {
  id: string;
  workspaceId: 'default';
  siteKey: string;
  siteLabel: string;
  sheetId: string;
  sheetName: string;
  requestType: EditRequestType;
  rowId: string;
  srNo: string;
  itemDescription: string;
  proposedPatch: EditRequestPatch;
  previousSnapshot: EditRequestPatch;
  reason: string;
  status: EditRequestStatus;
  requestedByUid: string;
  requestedByEmail: string;
  requestedByName: string;
  reviewedByUid: string;
  reviewedByEmail: string;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}
