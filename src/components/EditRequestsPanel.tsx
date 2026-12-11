import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  DocumentSheet,
  EditRequest,
  EditRequestStatus,
  UserProfile,
  UserRole,
} from '../types/sheet';
import {
  buildEditRequestDiffs,
  formatRequestTypeLabel,
  isPrimaryAdminEmail,
} from '../utils/accessControl';

interface EditRequestsPanelProps {
  currentUser: UserProfile;
  sheets: DocumentSheet[];
  requests: EditRequest[];
  teamUsers: UserProfile[];
  onOpenNewRequest: () => void;
  onReviewRequest: (
    request: EditRequest,
    decision: 'approved' | 'rejected',
    reviewNote: string
  ) => Promise<void>;
  onWithdrawRequest: (requestId: string) => Promise<void>;
  onUpdateUserRole: (
    targetUid: string,
    targetEmail: string,
    nextRole: UserRole
  ) => Promise<void>;
}

const STATUS_STYLES: Record<EditRequestStatus, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  rejected: 'border-red-200 bg-red-50 text-red-700',
};

function formatDateTime(iso: string): string {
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

export function EditRequestsPanel({
  currentUser,
  sheets,
  requests,
  teamUsers,
  onOpenNewRequest,
  onReviewRequest,
  onWithdrawRequest,
  onUpdateUserRole,
}: EditRequestsPanelProps) {
  const isAdmin = currentUser.role === 'admin';
  const [statusFilter, setStatusFilter] = useState<'all' | EditRequestStatus>('all');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((r) =>
        statusFilter === 'all' ? true : r.status === statusFilter
      ),
    [requests, statusFilter]
  );

  const handleDecision = async (
    req: EditRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(req.id);
    try {
      await onReviewRequest(req, decision, reviewNotes[req.id] ?? '');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {isAdmin ? 'Team Edit Requests & Access Control' : 'My Edit Requests'}
            </h2>
            {pendingCount > 0 && (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-800">
                {pendingCount} pending
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {isAdmin
              ? 'Review proposed changes from team members. Approved edits are applied directly to the sheet and logged in site change history.'
              : 'Your account has view-only access. Raise structured edit requests here for Admin review and approval.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewRequest}
          disabled={sheets.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Raise Edit Request</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-[#0B4C6D] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          Showing {filteredRequests.length} request(s)
        </span>
      </div>

      {/* Requests List */}
      {filteredRequests.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            No {statusFilter === 'all' ? '' : `${statusFilter} `}edit requests yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isAdmin
              ? 'When team members propose updates or serial scans, their requests will appear here for approval.'
              : 'Click "Raise Edit Request" or open any sheet row in view-only mode to propose a change.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const diffs = buildEditRequestDiffs(req);
            const isBusy = busyId === req.id;
            const sheetExists = sheets.some((s) => s.id === req.sheetId);

            return (
              <article
                key={req.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          STATUS_STYLES[req.status]
                        }`}
                      >
                        {req.status}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {formatRequestTypeLabel(req.requestType)}
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {req.siteLabel}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs font-medium text-slate-700">
                        {req.sheetName}
                      </span>
                      {req.srNo && (
                        <>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="font-mono text-xs font-semibold text-[#0B4C6D]">
                            Row {req.srNo}
                          </span>
                        </>
                      )}
                    </div>
                    {req.itemDescription && (
                      <p className="text-xs font-medium text-slate-800">
                        {req.itemDescription}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>
                        Requested by{' '}
                        <strong className="text-slate-700">
                          {req.requestedByName}
                        </strong>{' '}
                        ({req.requestedByEmail})
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{formatDateTime(req.createdAt)}</span>
                      </span>
                    </div>
                  </div>

                  {!isAdmin && req.status === 'pending' && req.requestedByUid === currentUser.uid && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onWithdrawRequest(req.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Withdraw</span>
                    </button>
                  )}
                </div>

                {/* Reason */}
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Reason: </span>
                  {req.reason}
                </div>

                {/* Before -> After Diffs */}
                {diffs.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                          <th className="px-3 py-1.5">Field</th>
                          <th className="px-3 py-1.5">Current</th>
                          <th className="px-3 py-1.5">Proposed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {diffs.map((d) => (
                          <tr key={d.key}>
                            <td className="px-3 py-1.5 font-medium text-slate-700 whitespace-nowrap">
                              {d.label}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500 break-all">
                              {d.before}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0B4C6D] break-all">
                              {d.after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Admin Decision Controls or Outcome */}
                {req.status === 'pending' && isAdmin ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <input
                      type="text"
                      value={reviewNotes[req.id] ?? ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional approval/rejection note for team member..."
                      aria-label={`Review note for request ${req.id}`}
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecision(req, 'rejected')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !sheetExists}
                      title={!sheetExists ? 'Target sheet no longer exists' : undefined}
                      onClick={() => handleDecision(req, 'approved')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isBusy ? 'Applying...' : 'Approve & Apply'}</span>
                    </button>
                  </div>
                ) : (
                  req.status !== 'pending' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      <span>
                        Reviewed by{' '}
                        <strong className="text-slate-700">
                          {req.reviewedByEmail || 'Admin'}
                        </strong>
                        {req.reviewNote ? ` — "${req.reviewNote}"` : ''}
                      </span>
                      <span>{formatDateTime(req.updatedAt)}</span>
                    </div>
                  )
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Admin-only Team Role Management */}
      {isAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#0B4C6D]" aria-hidden="true" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Team Access & Role Management ({teamUsers.length})
                </h3>
                <p className="text-xs text-slate-500">
                  All signed-in team members default to view-only User access. Promote trusted leads to Admin or revert them anytime.
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Access Level</th>
                  <th className="px-4 py-2.5 text-right">Role Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamUsers.map((member) => {
                  const rootAdmin = isPrimaryAdminEmail(member.email);
                  return (
                    <tr key={member.uid} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {member.displayName}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {member.email}
                      </td>
                      <td className="px-4 py-3">
                        {rootAdmin ? (
                          <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#0B4C6D]">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            <span>Root Admin</span>
                          </span>
                        ) : member.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            <span>Admin</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            User (View-Only + Requests)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {rootAdmin ? (
                          <span className="text-[11px] text-slate-400">Protected</span>
                        ) : member.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUserRole(member.uid, member.email, 'user')
                            }
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Set View-Only User
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUserRole(member.uid, member.email, 'admin')
                            }
                            className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#0B4C6D] hover:bg-sky-100"
                          >
                            Promote to Admin
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
