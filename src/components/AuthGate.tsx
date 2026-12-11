import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ClipboardList,
  Eye,
  FileSpreadsheet,
  Lock,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { PRIMARY_ADMIN_EMAIL } from '../utils/accessControl';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google Sign-In.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 text-slate-900">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Top Accent Header */}
        <div className="border-b border-slate-200 bg-[#0B4C6D] px-6 py-5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
              <FileSpreadsheet className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">
                InfraSheet Studio
              </h1>
              <p className="text-xs text-sky-100">
                BharatNet GP Inventory, Certificates & Serial Tracking
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Sign in to access your team workspace
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              All GP sites, inventory sheets, certificates, and change history are secured with two-level role access.
            </p>
          </div>

          {/* Two-Level Access Overview */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B4C6D]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Admin Access</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                Primary Admin (<span className="font-mono font-semibold text-slate-800">{PRIMARY_ADMIN_EMAIL}</span>) & promoted admins manage sites, edit cells, sign sheets, and approve team edit requests.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Eye className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                <span>Team User Access</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                View-only access across sites, sheets, previews & audits, plus the ability to raise structured edit & serial scan requests.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#0B4C6D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#093e59] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center justify-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <ClipboardList className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Verified Google account required for synced workspace access</span>
          </div>
        </div>
      </div>
    </div>
  );
}
