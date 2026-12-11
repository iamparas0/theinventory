import { X } from 'lucide-react';

interface ReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReferenceModal({ open, onClose }: ReferenceModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Original Reference Screenshot"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Original Uploaded Sheet Reference
            </h2>
            <p className="text-xs text-slate-500">
              BHARATNET PHASE- III GP INVENTORY SHEET · BLOCK - TEONTHER(3962) · GP - CHANDAI (147431)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          <img
            src="/assets/aistudio/image_fad3d5f9.png"
            alt="Original BharatNet Phase-III GP Inventory Sheet screenshot"
            className="mx-auto w-full rounded border border-slate-300 bg-white shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}
