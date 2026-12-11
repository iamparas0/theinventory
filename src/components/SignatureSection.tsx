import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, Trash2, Upload, X } from 'lucide-react';
import type { RepresentativeSignatory } from '../types/sheet';

interface SignatureSectionProps {
  leftSignatory: RepresentativeSignatory;
  rightSignatory: RepresentativeSignatory;
  borderColor: string;
  readOnly?: boolean;
  onUpdateLeft: (updated: RepresentativeSignatory) => void;
  onUpdateRight: (updated: RepresentativeSignatory) => void;
}

interface SignaturePadModalProps {
  roleTitle: string;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

function SignaturePadModal({ roleTitle, onSave, onClose }: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [inkColor, setInkColor] = useState('#1e293b');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = inkColor;
  }, [inkColor]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onSave(canvas.toDataURL('image/png'));
  };

  const handleUploadImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSave(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Draw signature for ${roleTitle}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Digital Signature Pad
            </h3>
            <p className="text-xs text-slate-500">{roleTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signature pad"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Ink color:</span>
              <button
                type="button"
                onClick={() => setInkColor('#1e293b')}
                aria-label="Black ink"
                className={`h-6 w-6 rounded-full border-2 bg-slate-800 ${
                  inkColor === '#1e293b' ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-300'
                }`}
              />
              <button
                type="button"
                onClick={() => setInkColor('#1d4ed8')}
                aria-label="Blue ink"
                className={`h-6 w-6 rounded-full border-2 bg-blue-700 ${
                  inkColor === '#1d4ed8' ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-300'
                }`}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadImage(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Image</span>
              </button>
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50/70">
            <canvas
              ref={canvasRef}
              width={520}
              height={180}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-44 w-full cursor-crosshair touch-none bg-white"
            />
          </div>
          <p className="text-xs text-slate-500">
            Draw inside the box above with mouse or touch, or upload a transparent signature scan.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasStroke}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4C6D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093e59] disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Apply Signature</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function SignatureSection({
  leftSignatory,
  rightSignatory,
  borderColor,
  readOnly = false,
  onUpdateLeft,
  onUpdateRight,
}: SignatureSectionProps) {
  const [padTarget, setPadTarget] = useState<'left' | 'right' | null>(null);

  const renderSide = (
    side: 'left' | 'right',
    sig: RepresentativeSignatory,
    onChange: (next: RepresentativeSignatory) => void
  ) => (
    <div
      className="flex flex-col border-t"
      style={{ borderColor }}
    >
      <div
        className="border-b bg-white px-3 py-1.5 text-center"
        style={{ borderColor }}
      >
        <input
          type="text"
          value={sig.roleTitle}
          readOnly={readOnly}
          onChange={(e) => !readOnly && onChange({ ...sig, roleTitle: e.target.value })}
          aria-label={`${side} signatory role title`}
          className="w-full bg-transparent text-center font-display text-sm font-bold tracking-wide text-slate-900 focus:bg-sky-50/50 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-[72px_1fr] border-b" style={{ borderColor }}>
        <div
          className="flex items-center justify-center border-r bg-slate-50/60 px-2 py-2 text-xs font-bold text-slate-800"
          style={{ borderColor }}
        >
          NAME
        </div>
        <div className="px-3 py-1.5">
          <input
            type="text"
            value={sig.name}
            readOnly={readOnly}
            placeholder={readOnly ? '—' : 'Enter representative name'}
            onChange={(e) => !readOnly && onChange({ ...sig, name: e.target.value })}
            aria-label={`${sig.roleTitle} name`}
            className="w-full bg-transparent text-center text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-sky-50/50 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-[72px_1fr] border-b" style={{ borderColor }}>
        <div
          className="flex items-center justify-center border-r bg-slate-50/60 px-2 py-2 text-xs font-bold text-slate-800"
          style={{ borderColor }}
        >
          SIGN
        </div>
        <div className="flex min-h-[76px] items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-1 items-center justify-center">
            {sig.signatureDataUrl ? (
              <img
                src={sig.signatureDataUrl}
                alt={`${sig.roleTitle} signature`}
                className="max-h-14 max-w-[210px] object-contain"
              />
            ) : (
              <span className="text-xs text-slate-400">No signature applied</span>
            )}
          </div>
          {!readOnly && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setPadTarget(side)}
                aria-label={`Sign for ${sig.roleTitle}`}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <PenTool className="h-3 w-3" aria-hidden="true" />
                <span>{sig.signatureDataUrl ? 'Re-sign' : 'Sign'}</span>
              </button>
              {sig.signatureDataUrl && (
                <button
                  type="button"
                  onClick={() => onChange({ ...sig, signatureDataUrl: '' })}
                  aria-label={`Clear signature for ${sig.roleTitle}`}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[72px_1fr]">
        <div
          className="flex items-center justify-center border-r bg-slate-50/60 px-2 py-2 text-xs font-bold text-slate-800"
          style={{ borderColor }}
        >
          DATE
        </div>
        <div className="px-3 py-1.5">
          <input
            type="date"
            value={sig.date}
            readOnly={readOnly}
            disabled={readOnly}
            onChange={(e) => !readOnly && onChange({ ...sig, date: e.target.value })}
            aria-label={`${sig.roleTitle} date`}
            className="w-full bg-transparent text-center font-mono text-xs font-medium text-slate-800 focus:bg-sky-50/50 focus:outline-none disabled:opacity-90"
          />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div
        className="grid grid-cols-1 md:grid-cols-2 border-x border-b bg-white"
        style={{ borderColor }}
      >
        <div className="md:border-r" style={{ borderColor }}>
          {renderSide('left', leftSignatory, onUpdateLeft)}
        </div>
        <div>{renderSide('right', rightSignatory, onUpdateRight)}</div>
      </div>

      {padTarget && (
        <SignaturePadModal
          roleTitle={
            padTarget === 'left' ? leftSignatory.roleTitle : rightSignatory.roleTitle
          }
          onClose={() => setPadTarget(null)}
          onSave={(dataUrl) => {
            if (padTarget === 'left') {
              onUpdateLeft({ ...leftSignatory, signatureDataUrl: dataUrl });
            } else {
              onUpdateRight({ ...rightSignatory, signatureDataUrl: dataUrl });
            }
            setPadTarget(null);
          }}
        />
      )}
    </>
  );
}
