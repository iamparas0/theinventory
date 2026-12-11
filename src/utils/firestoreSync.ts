import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  DocumentSheet,
  EditRequest,
  EditRequestPatch,
  EditRequestType,
  SiteChangeLogEntry,
  UserProfile,
  UserRole,
} from '../types/sheet';
import {
  applyApprovedEditRequest,
  isPrimaryAdminEmail,
  resolveEffectiveRole,
  sanitizePatchObject,
  sortUsersAdminFirst,
} from './accessControl';
import { createSiteChangeLog } from './siteOrganization';
import { makeId } from './sheetLogic';

const WORKSPACE_ID = 'default' as const;

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || makeId(fallbackPrefix);
}

function toIsoString(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: unknown }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function serializeSheetForFirestore(sheet: DocumentSheet, actorUid: string) {
  const nowIso = (sheet.updatedAt || new Date().toISOString()).slice(0, 64);
  return {
    id: sanitizeId(sheet.id, 'sheet'),
    workspaceId: WORKSPACE_ID,
    name: (sheet.name || 'Untitled Sheet').slice(0, 160),
    kind: sheet.kind === 'certificate' ? 'certificate' : 'inventory',
    bannerTitle: (sheet.bannerTitle || 'INVENTORY SHEET').slice(0, 240),
    themeId: sheet.themeId || 'bharatnet-teal',
    autoCalcScope: sheet.autoCalcScope !== false,
    autoCalcBalance: Boolean(sheet.autoCalcBalance),
    showWatermark: Boolean(sheet.showWatermark),
    watermarkText: (sheet.watermarkText ?? '').slice(0, 60),
    metadata: {
      blockLabel: sheet.metadata?.blockLabel ?? '',
      gpLabel: sheet.metadata?.gpLabel ?? '',
      documentRef: sheet.metadata?.documentRef ?? '',
      locationCode: sheet.metadata?.locationCode ?? '',
      certificateStatement: sheet.metadata?.certificateStatement ?? '',
    },
    columnLabels: { ...sheet.columnLabels },
    rows: (sheet.rows ?? []).slice(0, 200).map((row) => ({
      ...row,
      shaded: Boolean(row.shaded),
      usedSubComponents: Array.isArray(row.usedSubComponents)
        ? row.usedSubComponents.map((sub) => ({
            id: sub.id || makeId('sub'),
            makeAndModel: sub.makeAndModel ?? '',
            componentLabel: sub.componentLabel ?? '',
            serialNumber: sub.serialNumber ?? '',
          }))
        : [],
    })),
    leftSignatory: {
      roleTitle: sheet.leftSignatory?.roleTitle ?? '',
      name: sheet.leftSignatory?.name ?? '',
      signatureDataUrl: sheet.leftSignatory?.signatureDataUrl ?? '',
      date: sheet.leftSignatory?.date ?? '',
      designation: sheet.leftSignatory?.designation ?? '',
    },
    rightSignatory: {
      roleTitle: sheet.rightSignatory?.roleTitle ?? '',
      name: sheet.rightSignatory?.name ?? '',
      signatureDataUrl: sheet.rightSignatory?.signatureDataUrl ?? '',
      date: sheet.rightSignatory?.date ?? '',
      designation: sheet.rightSignatory?.designation ?? '',
    },
    updatedAt: nowIso,
    updatedByUid: sanitizeId(actorUid, 'uid'),
    serverUpdatedAt: serverTimestamp(),
  };
}

function serializeChangeLogForFirestore(
  entry: SiteChangeLogEntry,
  actorUid: string,
  actorEmail: string
) {
  const safeId = sanitizeId(entry.id, 'chg');
  return {
    id: safeId,
    workspaceId: WORKSPACE_ID,
    siteKey: sanitizeId(entry.siteKey || 'general', 'site'),
    siteLabel: (entry.siteLabel || 'Site').slice(0, 160),
    sheetId: entry.sheetId ? sanitizeId(entry.sheetId, 'sheet') : '',
    sheetName: (entry.sheetName ?? '').slice(0, 160),
    category: entry.category,
    summary: (entry.summary || 'Updated record').slice(0, 500),
    detail: (entry.detail ?? '').slice(0, 500),
    actorUid: sanitizeId(actorUid, 'uid'),
    actorEmail: (actorEmail || 'admin@local').slice(0, 160),
    timestamp: (entry.timestamp || new Date().toISOString()).slice(0, 64),
    createdAt: serverTimestamp(),
  };
}

function deserializeSheet(raw: Record<string, unknown>): DocumentSheet {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? 'Untitled Sheet'),
    kind: raw.kind === 'certificate' ? 'certificate' : 'inventory',
    bannerTitle: String(raw.bannerTitle ?? ''),
    themeId: (raw.themeId as DocumentSheet['themeId']) ?? 'bharatnet-teal',
    autoCalcScope: raw.autoCalcScope !== false,
    autoCalcBalance: Boolean(raw.autoCalcBalance),
    showWatermark: Boolean(raw.showWatermark),
    watermarkText: String(raw.watermarkText ?? ''),
    metadata: (raw.metadata as DocumentSheet['metadata']) ?? {
      blockLabel: '',
      gpLabel: '',
      documentRef: '',
      locationCode: '',
    },
    columnLabels: raw.columnLabels as DocumentSheet['columnLabels'],
    rows: Array.isArray(raw.rows) ? (raw.rows as DocumentSheet['rows']) : [],
    leftSignatory: raw.leftSignatory as DocumentSheet['leftSignatory'],
    rightSignatory: raw.rightSignatory as DocumentSheet['rightSignatory'],
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
  };
}

function deserializeChangeLog(raw: Record<string, unknown>): SiteChangeLogEntry {
  return {
    id: String(raw.id ?? ''),
    siteKey: String(raw.siteKey ?? 'general'),
    siteLabel: String(raw.siteLabel ?? 'Site'),
    sheetId: raw.sheetId ? String(raw.sheetId) : undefined,
    sheetName: raw.sheetName ? String(raw.sheetName) : undefined,
    category: (raw.category as SiteChangeLogEntry['category']) ?? 'cell-edited',
    summary: String(raw.summary ?? ''),
    detail: raw.detail ? String(raw.detail) : undefined,
    timestamp: String(raw.timestamp ?? toIsoString(raw.createdAt)),
  };
}

function deserializeEditRequest(raw: Record<string, unknown>): EditRequest {
  return {
    id: String(raw.id ?? ''),
    workspaceId: 'default',
    siteKey: String(raw.siteKey ?? ''),
    siteLabel: String(raw.siteLabel ?? ''),
    sheetId: String(raw.sheetId ?? ''),
    sheetName: String(raw.sheetName ?? ''),
    requestType: (raw.requestType as EditRequestType) ?? 'row-edit',
    rowId: String(raw.rowId ?? ''),
    srNo: String(raw.srNo ?? ''),
    itemDescription: String(raw.itemDescription ?? ''),
    proposedPatch: (raw.proposedPatch as EditRequestPatch) ?? {},
    previousSnapshot: (raw.previousSnapshot as EditRequestPatch) ?? {},
    reason: String(raw.reason ?? ''),
    status: (raw.status as EditRequest['status']) ?? 'pending',
    requestedByUid: String(raw.requestedByUid ?? ''),
    requestedByEmail: String(raw.requestedByEmail ?? ''),
    requestedByName: String(raw.requestedByName ?? ''),
    reviewedByUid: String(raw.reviewedByUid ?? ''),
    reviewedByEmail: String(raw.reviewedByEmail ?? ''),
    reviewNote: String(raw.reviewNote ?? ''),
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

function deserializeUserProfile(raw: Record<string, unknown>): UserProfile {
  const email = String(raw.email ?? '');
  const rawRole = raw.role === 'admin' ? 'admin' : 'user';
  return {
    uid: String(raw.uid ?? ''),
    email,
    displayName: String(raw.displayName ?? (email.split('@')[0] || 'User')),
    role: resolveEffectiveRole(email, rawRole),
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const uid = sanitizeId(user.uid, 'uid');
  const email = (user.email ?? '').trim();
  const displayName = (user.displayName || email.split('@')[0] || 'Team Member').slice(0, 120);
  const path = `users/${uid}`;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const bootstrapRole: UserRole = isPrimaryAdminEmail(email) ? 'admin' : 'user';

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email: email.slice(0, 160),
        displayName,
        role: bootstrapRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        email,
        displayName,
        role: bootstrapRole,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const existing = deserializeUserProfile(snap.data() as Record<string, unknown>);
    if (existing.displayName !== displayName && displayName.length > 0) {
      await updateDoc(userRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...existing,
      displayName,
      role: resolveEffectiveRole(email, existing.role),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialWorkspaceIfEmpty(
  seedSheets: DocumentSheet[],
  seedLogs: SiteChangeLogEntry[],
  actor: UserProfile
): Promise<boolean> {
  if (actor.role !== 'admin') return false;
  try {
    const q = query(
      collection(db, 'sheets'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(1)
    );
    const existing = await getDocs(q);
    if (!existing.empty) return false;

    const batch = writeBatch(db);
    for (const sheet of seedSheets.slice(0, 10)) {
      const safeSheetId = sanitizeId(sheet.id, 'sheet');
      const ref = doc(db, 'sheets', safeSheetId);
      batch.set(ref, serializeSheetForFirestore({ ...sheet, id: safeSheetId }, actor.uid));
    }
    for (const log of seedLogs.slice(0, 15)) {
      const safeLogId = sanitizeId(log.id, 'chg');
      const ref = doc(db, 'siteChangeLogs', safeLogId);
      batch.set(
        ref,
        serializeChangeLogForFirestore({ ...log, id: safeLogId }, actor.uid, actor.email)
      );
    }
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sheets');
  }
}

export function subscribeWorkspaceData(params: {
  uid: string;
  isAdmin: boolean;
  onSheets: (sheets: DocumentSheet[]) => void;
  onChangeLogs: (logs: SiteChangeLogEntry[]) => void;
  onEditRequests: (requests: EditRequest[]) => void;
  onUsers?: (users: UserProfile[]) => void;
}): () => void {
  const unsubscribes: Array<() => void> = [];

  const sheetsQuery = query(
    collection(db, 'sheets'),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(100)
  );
  unsubscribes.push(
    onSnapshot(
      sheetsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => deserializeSheet(d.data() as Record<string, unknown>))
          .sort((a, b) => a.name.localeCompare(b.name));
        params.onSheets(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'sheets')
    )
  );

  const logsQuery = query(
    collection(db, 'siteChangeLogs'),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(150)
  );
  unsubscribes.push(
    onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => deserializeChangeLog(d.data() as Record<string, unknown>))
          .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
        params.onChangeLogs(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'siteChangeLogs')
    )
  );

  const requestsQuery = params.isAdmin
    ? query(
        collection(db, 'editRequests'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(100)
      )
    : query(
        collection(db, 'editRequests'),
        where('requestedByUid', '==', params.uid),
        limit(100)
      );

  unsubscribes.push(
    onSnapshot(
      requestsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => deserializeEditRequest(d.data() as Record<string, unknown>))
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        params.onEditRequests(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'editRequests')
    )
  );

  if (params.isAdmin && params.onUsers) {
    const usersQuery = query(collection(db, 'users'), limit(100));
    const onUsersCb = params.onUsers;
    unsubscribes.push(
      onSnapshot(
        usersQuery,
        (snap) => {
          const list = snap.docs.map((d) =>
            deserializeUserProfile(d.data() as Record<string, unknown>)
          );
          onUsersCb(sortUsersAdminFirst(list));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'users')
      )
    );
  }

  return () => {
    for (const unsub of unsubscribes) {
      unsub();
    }
  };
}

export async function saveSheetsAndLogsBatch(params: {
  sheets: DocumentSheet[];
  logs: SiteChangeLogEntry[];
  actor: UserProfile;
}): Promise<void> {
  if (params.actor.role !== 'admin') return;
  try {
    const batch = writeBatch(db);
    for (const sheet of params.sheets) {
      const safeId = sanitizeId(sheet.id, 'sheet');
      batch.set(
        doc(db, 'sheets', safeId),
        serializeSheetForFirestore({ ...sheet, id: safeId }, params.actor.uid)
      );
    }
    for (const log of params.logs.slice(0, 25)) {
      const safeLogId = sanitizeId(log.id, 'chg');
      batch.set(
        doc(db, 'siteChangeLogs', safeLogId),
        serializeChangeLogForFirestore(
          { ...log, id: safeLogId },
          params.actor.uid,
          params.actor.email
        )
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sheets');
  }
}

export async function deleteSheetFromFirestore(params: {
  sheetId: string;
  log?: SiteChangeLogEntry | null;
  actor: UserProfile;
}): Promise<void> {
  if (params.actor.role !== 'admin') return;
  const safeId = sanitizeId(params.sheetId, 'sheet');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'sheets', safeId));
    if (params.log) {
      const safeLogId = sanitizeId(params.log.id, 'chg');
      batch.set(
        doc(db, 'siteChangeLogs', safeLogId),
        serializeChangeLogForFirestore(
          { ...params.log, id: safeLogId },
          params.actor.uid,
          params.actor.email
        )
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sheets/${safeId}`);
  }
}

export async function createEditRequestInFirestore(params: {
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
  requester: UserProfile;
}): Promise<string> {
  const id = sanitizeId(makeId('req'), 'req');
  const path = `editRequests/${id}`;
  try {
    await setDoc(doc(db, 'editRequests', id), {
      id,
      workspaceId: WORKSPACE_ID,
      siteKey: sanitizeId(params.siteKey || 'general', 'site'),
      siteLabel: (params.siteLabel || 'Site').slice(0, 160),
      sheetId: sanitizeId(params.sheet.id, 'sheet'),
      sheetName: (params.sheet.name || 'Sheet').slice(0, 160),
      requestType: params.requestType,
      rowId: (params.rowId || '').slice(0, 128),
      srNo: (params.srNo || '').slice(0, 40),
      itemDescription: (params.itemDescription || '').slice(0, 500),
      proposedPatch: sanitizePatchObject(params.proposedPatch),
      previousSnapshot: sanitizePatchObject(params.previousSnapshot),
      reason: (params.reason.trim() || 'Requested field update').slice(0, 500),
      status: 'pending',
      requestedByUid: sanitizeId(params.requester.uid, 'uid'),
      requestedByEmail: params.requester.email.slice(0, 160),
      requestedByName: (params.requester.displayName || 'Team Member').slice(0, 120),
      reviewedByUid: '',
      reviewedByEmail: '',
      reviewNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewEditRequestInFirestore(params: {
  request: EditRequest;
  decision: 'approved' | 'rejected';
  reviewNote: string;
  targetSheet?: DocumentSheet;
  reviewer: UserProfile;
}): Promise<DocumentSheet | null> {
  if (params.reviewer.role !== 'admin') return null;
  const reqId = sanitizeId(params.request.id, 'req');
  const reqPath = `editRequests/${reqId}`;

  try {
    const batch = writeBatch(db);
    let updatedSheet: DocumentSheet | null = null;

    if (params.decision === 'approved' && params.targetSheet) {
      const applied = applyApprovedEditRequest(params.targetSheet, params.request);
      updatedSheet = applied.updatedSheet;

      if (params.request.requestType !== 'site-note') {
        const safeSheetId = sanitizeId(updatedSheet.id, 'sheet');
        batch.set(
          doc(db, 'sheets', safeSheetId),
          serializeSheetForFirestore(updatedSheet, params.reviewer.uid)
        );
      }

      const log = createSiteChangeLog({
        sheet: updatedSheet,
        siteKey: params.request.siteKey,
        siteLabel: params.request.siteLabel,
        category: applied.logCategory,
        summary: applied.logSummary,
        detail: applied.logDetail,
        timestamp: updatedSheet.updatedAt,
      });
      const safeLogId = sanitizeId(log.id, 'chg');
      batch.set(
        doc(db, 'siteChangeLogs', safeLogId),
        serializeChangeLogForFirestore(
          { ...log, id: safeLogId },
          params.reviewer.uid,
          params.reviewer.email
        )
      );
    }

    batch.update(doc(db, 'editRequests', reqId), {
      status: params.decision,
      reviewedByUid: sanitizeId(params.reviewer.uid, 'uid'),
      reviewedByEmail: params.reviewer.email.slice(0, 160),
      reviewNote: params.reviewNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return updatedSheet;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}

export async function cancelPendingEditRequestInFirestore(
  requestId: string
): Promise<void> {
  const safeId = sanitizeId(requestId, 'req');
  const path = `editRequests/${safeId}`;
  try {
    await deleteDoc(doc(db, 'editRequests', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateUserRoleInFirestore(params: {
  targetUid: string;
  targetEmail: string;
  nextRole: UserRole;
  actor: UserProfile;
}): Promise<void> {
  if (params.actor.role !== 'admin') return;
  if (isPrimaryAdminEmail(params.targetEmail) && params.nextRole !== 'admin') {
    throw new Error('Root admin role cannot be revoked.');
  }
  const safeUid = sanitizeId(params.targetUid, 'uid');
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      role: params.nextRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
