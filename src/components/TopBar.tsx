import { Download, LogOut, Menu, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../types/sheet';

export type WorkspaceTab =
  | 'sites'
  | 'editor'
  | 'preview'
  | 'scanner'
  | 'audit'
  | 'templates'
  | 'requests';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
  onToggleMobileMenu: () => void;
  issueCount: number;
  pendingRequestCount: number;
  currentUser: UserProfile;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'sites', label: 'Sites' },
  { id: 'editor', label: 'Sheet Editor' },
  { id: 'preview', label: 'Document Preview' },
  { id: 'scanner', label: 'Scan Serials' },
  { id: 'audit', label: 'Audit & Serials' },
  { id: 'requests', label: 'Edit Requests' },
  { id: 'templates', label: 'Templates' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenExport,
  onToggleMobileMenu,
  issueCount,
  pendingRequestCount,
  currentUser,
  onSignOut,
}: TopBarProps) {
  const isAdmin = currentUser.role === 'admin';

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
      {/* Zone 1: Brand wordmark + mobile drawer button */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle sheets menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4C6D] lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('sites');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          InfraSheet Studio
        </a>
      </div>

      {/* Zone 2: Single-line nav links */}
      <nav aria-label="Workspace Views" className="hidden lg:flex items-center gap-4 xl:gap-5">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4C6D] ${
                isActive ? 'text-[#0B4C6D]' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{item.label}</span>
              {item.id === 'audit' && issueCount > 0 && (
                <span className="ml-1 font-mono text-xs text-amber-700 tabular-nums">
                  ({issueCount})
                </span>
              )}
              {item.id === 'requests' && pendingRequestCount > 0 && (
                <span className="ml-1 font-mono text-xs text-[#0B4C6D] tabular-nums">
                  ({pendingRequestCount})
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0B4C6D]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Role + Sign Out + Primary Export CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          title={`${currentUser.displayName} (${currentUser.email})`}
          className="hidden sm:flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
        >
          {isAdmin && (
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B4C6D] shrink-0" aria-hidden="true" />
          )}
          <span className="max-w-[110px] truncate font-medium text-slate-700">
            {currentUser.displayName}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              isAdmin
                ? 'bg-[#D6EEF8] text-[#0B4C6D]'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {isAdmin ? 'Admin' : 'View-Only'}
          </span>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title={`Sign out (${currentUser.email})`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B4C6D] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#093e59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4C6D] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export Sheet</span>
        </button>
      </div>
    </header>
  );
}
