import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Edit3,
  ExternalLink,
  ImageUp,
  Layers,
  QrCode,
  ScanLine,
  Search,
  Sparkles,
  StopCircle,
  Zap,
} from 'lucide-react';
import type { DocumentSheet, InventoryRow, UserRole } from '../types/sheet';
import {
  applySerialToSheet,
  findSerialLocationsInSheet,
  parseScannedPayload,
  splitBatchScanInput,
  suggestTargetForSerial,
  type ScanBucket,
  type SerialAutoSuggestion,
} from '../utils/serialScanner';
import { resolveRowQuantities, splitSerialLines } from '../utils/sheetLogic';

interface SerialScannerFormProps {
  sheet: DocumentSheet;
  sheets: DocumentSheet[];
  userRole?: UserRole;
  onSelectSheet: (sheetId: string) => void;
  onUpdateSheet: (updater: (prev: DocumentSheet) => DocumentSheet) => void;
  onSubmitSerialEditRequest?: (params: {
    sheet: DocumentSheet;
    row: InventoryRow;
    bucket: ScanBucket;
    serial: string;
    subComponentId?: string;
    subComponentLabel?: string;
    makeModel?: string;
    moveFromBalance: boolean;
    reason: string;
  }) => Promise<void>;
  onJumpToEditor: (sheetId: string, rowId?: string) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface ScanHistoryEntry {
  id: string;
  serial: string;
  rowId: string;
  srNo: string;
  subComponentId?: string;
  componentLabel?: string;
  bucket: ScanBucket;
  summary: string;
  timestamp: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function SerialScannerForm({
  sheet,
  sheets,
  userRole = 'admin',
  onSelectSheet,
  onUpdateSheet,
  onSubmitSerialEditRequest,
  onJumpToEditor,
  onNotify,
}: SerialScannerFormProps) {
  const isViewOnly = userRole !== 'admin';
  const [requestReason, setRequestReason] = useState('Field serial scan verification');
  const scanInputRef = useRef<HTMLInputElement>(null);
  const serialEditRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const [scanPayload, setScanPayload] = useState('');
  const [serialValue, setSerialValue] = useState('');
  const [editingOriginal, setEditingOriginal] = useState<string | undefined>(undefined);
  const [targetRowId, setTargetRowId] = useState<string>(() => sheet.rows[0]?.id ?? '');
  const [targetBucket, setTargetBucket] = useState<ScanBucket>('used');
  const [targetSubId, setTargetSubId] = useState<string>('');
  const [newSubLabel, setNewSubLabel] = useState('COMPONENT');
  const [makeModelValue, setMakeModelValue] = useState('');
  const [updateMakeModel, setUpdateMakeModel] = useState(false);
  const [moveFromBalance, setMoveFromBalance] = useState(true);
  const [syncUsedQty, setSyncUsedQty] = useState(true);
  const [rapidAutoFill, setRapidAutoFill] = useState(false);
  const [targetLockedByUser, setTargetLockedByUser] = useState(false);

  const [slotSearch, setSlotSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState<'all' | 'empty' | 'filled'>('all');
  const [history, setHistory] = useState<ScanHistoryEntry[]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Sync default row when active sheet switches
  useEffect(() => {
    if (!sheet.rows.some((r) => r.id === targetRowId)) {
      const firstRow = sheet.rows[0];
      setTargetRowId(firstRow?.id ?? '');
      setTargetSubId('');
      setMakeModelValue(firstRow?.usedMakeModel ?? '');
    }
  }, [sheet.id, sheet.rows, targetRowId]);

  // Focus scan bar on mount
  useEffect(() => {
    scanInputRef.current?.focus();
  }, []);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const selectedRow = useMemo(
    () => sheet.rows.find((r) => r.id === targetRowId) ?? sheet.rows[0],
    [sheet.rows, targetRowId]
  );

  const autoSuggestion: SerialAutoSuggestion | null = useMemo(() => {
    if (!serialValue.trim()) return null;
    return suggestTargetForSerial(sheet, serialValue);
  }, [sheet, serialValue]);

  const existingLocations = useMemo(() => {
    if (!serialValue.trim()) return [];
    return findSerialLocationsInSheet(sheet, serialValue);
  }, [sheet, serialValue]);

  const applySuggestionFields = (suggestion: SerialAutoSuggestion | null) => {
    if (!suggestion) return;
    setTargetRowId(suggestion.rowId);
    setTargetBucket(
      suggestion.existingLocation?.bucket === 'balance' && moveFromBalance
        ? 'used'
        : suggestion.bucket
    );
    setTargetSubId(suggestion.subComponentId ?? '');
    if (suggestion.makeModel) {
      setMakeModelValue(suggestion.makeModel);
    }
  };

  const handleScanTextChange = (raw: string) => {
    setScanPayload(raw);
    setFormError(null);
    const parsed = parseScannedPayload(raw);
    setSerialValue(parsed.serial);
    setEditingOriginal(undefined);

    if (!targetLockedByUser && parsed.serial) {
      const suggestion = suggestTargetForSerial(sheet, parsed.serial, parsed.extractedLabel);
      applySuggestionFields(suggestion);
      if (parsed.extractedMakeModel) {
        setMakeModelValue(parsed.extractedMakeModel);
      }
    }
  };

  const handleRowSelectChange = (nextRowId: string) => {
    setTargetLockedByUser(true);
    setTargetRowId(nextRowId);
    const nextRow = sheet.rows.find((r) => r.id === nextRowId);
    if (nextRow) {
      const firstEmptySub = nextRow.usedSubComponents.find((s) => !s.serialNumber.trim());
      setTargetSubId(firstEmptySub ? firstEmptySub.id : '');
      setMakeModelValue(
        firstEmptySub?.makeAndModel ||
          (targetBucket === 'used' ? nextRow.usedMakeModel : nextRow.balanceMakeModel)
      );
    }
  };

  const handleSubSelectChange = (nextSubId: string) => {
    setTargetLockedByUser(true);
    setTargetSubId(nextSubId);
    if (nextSubId && nextSubId !== 'NEW_SUB' && selectedRow) {
      const sub = selectedRow.usedSubComponents.find((s) => s.id === nextSubId);
      if (sub?.makeAndModel) {
        setMakeModelValue(sub.makeAndModel);
      }
    }
  };

  const executeAutoFill = (overrideRawInput?: string) => {
    setFormError(null);
    const rawToProcess = overrideRawInput ?? serialValue;
    const batchItems = splitBatchScanInput(rawToProcess);

    if (batchItems.length === 0) {
      setFormError('Scan or enter a serial number before auto-filling.');
      return;
    }

    // Single serial assignment/edit (common interactive flow)
    if (batchItems.length === 1) {
      const parsed = parseScannedPayload(batchItems[0]);
      const cleanSerial = parsed.serial.trim();
      if (!cleanSerial) {
        setFormError('Enter a valid serial number.');
        return;
      }

      let rowIdToUse = targetRowId;
      let bucketToUse = targetBucket;
      let subIdToUse = targetSubId;
      let makeModelToUse = makeModelValue;

      if (!targetLockedByUser && overrideRawInput !== undefined) {
        const s = suggestTargetForSerial(sheet, cleanSerial, parsed.extractedLabel);
        if (s) {
          rowIdToUse = s.rowId;
          bucketToUse =
            s.existingLocation?.bucket === 'balance' && moveFromBalance ? 'used' : s.bucket;
          subIdToUse = s.subComponentId ?? '';
          makeModelToUse = parsed.extractedMakeModel || s.makeModel || makeModelToUse;
        }
      }

      if (isViewOnly && onSubmitSerialEditRequest) {
        const targetRow = sheet.rows.find((r) => r.id === rowIdToUse) ?? sheet.rows[0];
        if (!targetRow) {
          setFormError('No matching row found in the selected sheet.');
          return;
        }
        const subLabel =
          subIdToUse === 'NEW_SUB'
            ? newSubLabel.trim().toUpperCase()
            : targetRow.usedSubComponents.find((sub) => sub.id === subIdToUse)?.componentLabel;

        void onSubmitSerialEditRequest({
          sheet,
          row: targetRow,
          bucket: bucketToUse,
          serial: cleanSerial,
          subComponentId: bucketToUse === 'used' ? subIdToUse || undefined : undefined,
          subComponentLabel: subLabel,
          makeModel: updateMakeModel ? makeModelToUse : undefined,
          moveFromBalance,
          reason: requestReason.trim() || 'Field serial scan verification',
        });

        const entry: ScanHistoryEntry = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          serial: cleanSerial,
          rowId: targetRow.id,
          srNo: targetRow.srNo || '—',
          subComponentId: subIdToUse || undefined,
          componentLabel: subLabel,
          bucket: bucketToUse,
          summary: `Requested Admin approval to fill "${cleanSerial}"`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        };
        setHistory((prev) => [entry, ...prev].slice(0, 20));
        setScanPayload('');
        setSerialValue('');
        setEditingOriginal(undefined);
        setTargetLockedByUser(false);
        scanInputRef.current?.focus();
        return;
      }

      let resultSummary = '';
      let matchedRowSr = '';
      let matchedSubLabel: string | undefined;

      onUpdateSheet((prev) => {
        const targetRow = prev.rows.find((r) => r.id === rowIdToUse) ?? prev.rows[0];
        if (!targetRow) return prev;
        matchedRowSr = targetRow.srNo;
        matchedSubLabel =
          subIdToUse === 'NEW_SUB'
            ? newSubLabel.trim().toUpperCase()
            : targetRow.usedSubComponents.find((sub) => sub.id === subIdToUse)?.componentLabel;

        const applied = applySerialToSheet(prev, {
          rowId: targetRow.id,
          bucket: bucketToUse,
          serial: cleanSerial,
          replaceOriginalSerial: editingOriginal,
          subComponentId: bucketToUse === 'used' ? subIdToUse || undefined : undefined,
          newSubLabel,
          makeModel: makeModelToUse,
          updateMakeModel,
          moveFromBalanceIfPresent: moveFromBalance,
          syncUsedQty,
        });
        resultSummary = applied.summary;
        return applied.sheet;
      });

      const entry: ScanHistoryEntry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        serial: cleanSerial,
        rowId: rowIdToUse,
        srNo: matchedRowSr || selectedRow?.srNo || '—',
        subComponentId: subIdToUse || undefined,
        componentLabel: matchedSubLabel,
        bucket: bucketToUse,
        summary: resultSummary || `Auto-filled "${cleanSerial}"`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };

      setHistory((prev) => [entry, ...prev].slice(0, 20));
      onNotify(entry.summary);

      // Reset scan inputs for rapid next scan while preserving target lock only if NEW_SUB was used
      setScanPayload('');
      setSerialValue('');
      setEditingOriginal(undefined);
      if (subIdToUse === 'NEW_SUB') {
        setTargetSubId('');
      }
      setTargetLockedByUser(false);
      scanInputRef.current?.focus();
      return;
    }

    // Batch multi-line scan auto-fill
    if (isViewOnly && onSubmitSerialEditRequest) {
      const reqEntries: ScanHistoryEntry[] = [];
      for (const rawLine of batchItems) {
        const parsed = parseScannedPayload(rawLine);
        if (!parsed.serial) continue;
        const suggestion = suggestTargetForSerial(
          sheet,
          parsed.serial,
          parsed.extractedLabel
        );
        const rowId = targetLockedByUser
          ? targetRowId
          : (suggestion?.rowId ?? targetRowId);
        const bucket: ScanBucket = targetLockedByUser
          ? targetBucket
          : suggestion?.existingLocation?.bucket === 'balance' && moveFromBalance
            ? 'used'
            : (suggestion?.bucket ?? targetBucket);
        const subId = targetLockedByUser ? targetSubId : (suggestion?.subComponentId ?? '');
        const rowObj = sheet.rows.find((r) => r.id === rowId);
        if (!rowObj) continue;

        const subLabel = rowObj.usedSubComponents.find((s) => s.id === subId)?.componentLabel;
        void onSubmitSerialEditRequest({
          sheet,
          row: rowObj,
          bucket,
          serial: parsed.serial,
          subComponentId: bucket === 'used' ? subId || undefined : undefined,
          subComponentLabel: subLabel,
          makeModel: updateMakeModel
            ? parsed.extractedMakeModel || suggestion?.makeModel || makeModelValue
            : undefined,
          moveFromBalance,
          reason: requestReason.trim() || 'Batch serial scan verification',
        });

        reqEntries.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          serial: parsed.serial,
          rowId,
          srNo: rowObj.srNo || '—',
          subComponentId: subId || undefined,
          componentLabel: subLabel,
          bucket,
          summary: `Requested Admin approval for "${parsed.serial}"`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        });
      }
      setHistory((prev) => [...reqEntries.reverse(), ...prev].slice(0, 20));
      setScanPayload('');
      setSerialValue('');
      setEditingOriginal(undefined);
      setTargetLockedByUser(false);
      scanInputRef.current?.focus();
      return;
    }

    let workingSheet = sheet;
    const batchEntries: ScanHistoryEntry[] = [];

    for (const rawLine of batchItems) {
      const parsed = parseScannedPayload(rawLine);
      if (!parsed.serial) continue;
      const suggestion = suggestTargetForSerial(
        workingSheet,
        parsed.serial,
        parsed.extractedLabel
      );
      const rowId = targetLockedByUser
        ? targetRowId
        : (suggestion?.rowId ?? targetRowId);
      const bucket: ScanBucket = targetLockedByUser
        ? targetBucket
        : suggestion?.existingLocation?.bucket === 'balance' && moveFromBalance
          ? 'used'
          : (suggestion?.bucket ?? targetBucket);
      const subId = targetLockedByUser ? targetSubId : (suggestion?.subComponentId ?? '');
      const rowObj = workingSheet.rows.find((r) => r.id === rowId);

      const applied = applySerialToSheet(workingSheet, {
        rowId,
        bucket,
        serial: parsed.serial,
        subComponentId: bucket === 'used' ? subId || undefined : undefined,
        newSubLabel,
        makeModel: parsed.extractedMakeModel || suggestion?.makeModel || makeModelValue,
        updateMakeModel,
        moveFromBalanceIfPresent: moveFromBalance,
        syncUsedQty,
      });

      workingSheet = applied.sheet;
      batchEntries.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        serial: parsed.serial,
        rowId,
        srNo: rowObj?.srNo || '—',
        subComponentId: subId || undefined,
        componentLabel: rowObj?.usedSubComponents.find((s) => s.id === subId)?.componentLabel,
        bucket,
        summary: applied.summary,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    }

    onUpdateSheet(() => workingSheet);
    setHistory((prev) => [...batchEntries.reverse(), ...prev].slice(0, 20));
    onNotify(`Batch auto-filled ${batchEntries.length} serial numbers into "${sheet.name}".`);
    setScanPayload('');
    setSerialValue('');
    setEditingOriginal(undefined);
    setTargetLockedByUser(false);
    scanInputRef.current?.focus();
  };

  const handleLoadForEdit = (params: {
    serial: string;
    rowId: string;
    bucket: ScanBucket;
    subComponentId?: string;
    makeModel?: string;
  }) => {
    setFormError(null);
    setTargetLockedByUser(true);
    setScanPayload(params.serial);
    setSerialValue(params.serial);
    setEditingOriginal(params.serial);
    setTargetRowId(params.rowId);
    setTargetBucket(params.bucket);
    setTargetSubId(params.subComponentId ?? '');
    if (params.makeModel !== undefined) {
      setMakeModelValue(params.makeModel);
    }
    serialEditRef.current?.focus();
  };

  const handleTargetSlotForScan = (params: {
    rowId: string;
    bucket: ScanBucket;
    subComponentId?: string;
    makeModel?: string;
  }) => {
    setFormError(null);
    setTargetLockedByUser(true);
    setEditingOriginal(undefined);
    setTargetRowId(params.rowId);
    setTargetBucket(params.bucket);
    setTargetSubId(params.subComponentId ?? '');
    if (params.makeModel !== undefined) {
      setMakeModelValue(params.makeModel);
    }
    scanInputRef.current?.focus();
  };

  const startCameraScanner = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser context. You can still scan with a USB/Bluetooth barcode scanner, paste serials, or upload a barcode image.'
      );
      return;
    }

    if (!window.BarcodeDetector) {
      setCameraError(
        'Live camera barcode decoding (BarcodeDetector) is not supported in this browser. Use a USB/Bluetooth keyboard scanner or enter/paste serials directly.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);

      const detector = new window.BarcodeDetector({
        formats: ['code_128', 'code_39', 'qr_code', 'ean_13', 'data_matrix'],
      });

      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const firstValue = codes.find((c) => c.rawValue)?.rawValue;
          if (firstValue) {
            stopCamera();
            handleScanTextChange(firstValue);
            if (rapidAutoFill) {
              executeAutoFill(firstValue);
            } else {
              serialEditRef.current?.focus();
            }
            onNotify(`Scanned barcode: ${firstValue}`);
          }
        } catch {
          // Ignore transient frame decode failures
        }
      }, 350);
    } catch {
      stopCamera();
      setCameraError(
        'Camera permission was denied or no camera device was found. You can scan with a hardware barcode scanner or type/paste serial numbers below.'
      );
    }
  };

  const handleScanBarcodeImage = async (file: File) => {
    setCameraError(null);
    if (!window.BarcodeDetector) {
      setCameraError(
        'Barcode image decoding is not supported in this browser. Type or paste the serial number directly in the form.'
      );
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const detector = new window.BarcodeDetector();
      const codes = await detector.detect(bitmap);
      const value = codes.find((c) => c.rawValue)?.rawValue;
      if (!value) {
        setCameraError('No readable barcode or QR code detected in that image.');
        return;
      }
      handleScanTextChange(value);
      if (rapidAutoFill) {
        executeAutoFill(value);
      } else {
        serialEditRef.current?.focus();
      }
    } catch {
      setCameraError('Unable to decode barcode from the selected image.');
    }
  };

  const filteredRows = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return sheet.rows.filter((row) => {
      const usedSerials = splitSerialLines(row.usedSerialNumber);
      const balSerials = splitSerialLines(row.balanceSerialNumber);
      const subFilled = row.usedSubComponents.filter((s) => s.serialNumber.trim()).length;
      const subEmpty = row.usedSubComponents.filter((s) => !s.serialNumber.trim()).length;
      const hasAnyFilled = usedSerials.length > 0 || balSerials.length > 0 || subFilled > 0;
      const hasEmptySlot =
        subEmpty > 0 ||
        (usedSerials.length === 0 && row.usedSubComponents.length === 0);

      if (slotFilter === 'empty' && !hasEmptySlot) return false;
      if (slotFilter === 'filled' && !hasAnyFilled) return false;

      if (!q) return true;
      const haystack = [
        row.srNo,
        row.description,
        row.usedMakeModel,
        row.usedSerialNumber,
        row.balanceSerialNumber,
        ...row.usedSubComponents.flatMap((s) => [s.componentLabel, s.makeAndModel, s.serialNumber]),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sheet.rows, slotSearch, slotFilter]);

  const isMovingFromBalance =
    targetBucket === 'used' &&
    moveFromBalance &&
    existingLocations.some((l) => l.rowId === targetRowId && l.bucket === 'balance');

  const submitButtonLabel = isViewOnly
    ? 'Submit Serial Edit Request'
    : editingOriginal
      ? 'Update Serial in Sheet'
      : isMovingFromBalance
        ? 'Move Balance → Used & Fill'
        : 'Auto-Fill into Sheet';

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.08fr_0.92fr]">
      {/* Left: Scan & Edit Auto-Fill Form */}
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D6EEF8] text-[#0B4C6D]">
                <QrCode className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Serial Scan & Auto-Fill Form
                </h2>
                <p className="text-xs text-slate-500">
                  Scan hardware barcodes, edit the serial number, and auto-fill matching sheet rows.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="scanner-sheet-select"
                className="sr-only"
              >
                Target Sheet
              </label>
              <select
                id="scanner-sheet-select"
                aria-label="Target Sheet"
                value={sheet.id}
                onChange={(e) => {
                  setTargetLockedByUser(false);
                  onSelectSheet(e.target.value);
                }}
                className="max-w-[200px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                {sheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeAutoFill();
            }}
            className="space-y-4 p-5"
          >
            {/* Step 1: Scan Input + Camera / Image Tools */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="barcode-scan-input"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <ScanLine className="h-3.5 w-3.5 text-[#0B4C6D]" aria-hidden="true" />
                  <span>1. Scan Barcode / QR or Type Serial</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rapidAutoFill}
                      onChange={(e) => setRapidAutoFill(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                    />
                    <Zap className="h-3 w-3 text-amber-600" aria-hidden="true" />
                    <span>Auto-Fill on Enter</span>
                  </label>

                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCameraScanner}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      cameraActive
                        ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cameraActive ? (
                      <>
                        <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stop Camera</span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Camera Scan</span>
                      </>
                    )}
                  </button>

                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleScanBarcodeImage(file);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ImageUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan Image</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  ref={scanInputRef}
                  id="barcode-scan-input"
                  type="text"
                  value={scanPayload}
                  onChange={(e) => handleScanTextChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (rapidAutoFill) {
                        executeAutoFill(scanPayload);
                      } else {
                        serialEditRef.current?.focus();
                        serialEditRef.current?.select();
                      }
                    }
                  }}
                  placeholder="Scan barcode here (e.g. AT-3825-15-0330, SY-2511PTC13765, HUPS:DD2510...)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
                />
                {scanPayload && (
                  <button
                    type="button"
                    onClick={() => {
                      setScanPayload('');
                      setSerialValue('');
                      setEditingOriginal(undefined);
                      setTargetLockedByUser(false);
                      setFormError(null);
                      scanInputRef.current?.focus();
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Clear
                  </button>
                )}
              </div>

              {cameraActive && (
                <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="h-44 w-full object-cover"
                  />
                  <div className="bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-200">
                    Point a barcode or QR label at the camera — captured serial will auto-populate below.
                  </div>
                </div>
              )}

              {cameraError && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cameraError}</span>
                </div>
              )}
            </div>

            {/* Smart Match Insight */}
            {autoSuggestion && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                  autoSuggestion.confidence === 'exact-match'
                    ? autoSuggestion.existingLocation?.bucket === 'balance'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-sky-200 bg-sky-50 text-sky-900'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-medium">{autoSuggestion.reason}</span>
                </div>

                {autoSuggestion.existingLocation && !editingOriginal && (
                  <button
                    type="button"
                    onClick={() =>
                      handleLoadForEdit({
                        serial: autoSuggestion.existingLocation!.serial,
                        rowId: autoSuggestion.existingLocation!.rowId,
                        bucket: autoSuggestion.existingLocation!.bucket,
                        subComponentId: autoSuggestion.existingLocation!.subComponentId,
                        makeModel: autoSuggestion.existingLocation!.makeModel,
                      })
                    }
                    className="rounded-md border border-current/20 bg-white/80 px-2.5 py-1 text-[11px] font-semibold hover:bg-white"
                  >
                    Edit Existing in Place
                  </button>
                )}
              </div>
            )}

            {/* Step 2: Edit Serial Number & Destination */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="editable-serial-input"
                    className="text-xs font-semibold text-slate-800"
                  >
                    2. Edit Serial Number Before Auto-Fill
                  </label>
                  {editingOriginal && (
                    <span className="font-mono text-[11px] font-medium text-[#0B4C6D]">
                      Editing: {editingOriginal}
                    </span>
                  )}
                </div>
                <input
                  ref={serialEditRef}
                  id="editable-serial-input"
                  type="text"
                  value={serialValue}
                  onChange={(e) => {
                    setFormError(null);
                    setSerialValue(e.target.value);
                  }}
                  placeholder="Review, correct, or type final serial number..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-bold tracking-wide text-slate-900 focus:border-[#0B4C6D] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="target-row-select"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Target Equipment Row
                </label>
                <select
                  id="target-row-select"
                  value={selectedRow?.id ?? ''}
                  onChange={(e) => handleRowSelectChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
                >
                  {sheet.rows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.srNo ? `${row.srNo} — ` : ''}
                      {row.description.slice(0, 48)}
                      {row.description.length > 48 ? '…' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Target Quantity Column
                </span>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetLockedByUser(true);
                      setTargetBucket('used');
                    }}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      targetBucket === 'used'
                        ? 'bg-white text-[#0B4C6D] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Used / Deployed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetLockedByUser(true);
                      setTargetBucket('balance');
                      setTargetSubId('');
                    }}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      targetBucket === 'balance'
                        ? 'bg-white text-amber-800 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Balance Qty
                  </button>
                </div>
              </div>

              {targetBucket === 'used' && (
                <div>
                  <label
                    htmlFor="target-subcomponent-select"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Sub-Component Slot
                  </label>
                  <select
                    id="target-subcomponent-select"
                    value={targetSubId}
                    onChange={(e) => handleSubSelectChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
                  >
                    <option value="">Main Row Serial Number</option>
                    {selectedRow?.usedSubComponents.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.componentLabel}{' '}
                        {sub.serialNumber.trim()
                          ? `[${sub.serialNumber}]`
                          : '[EMPTY]'}
                      </option>
                    ))}
                    <option value="NEW_SUB">+ Create New Sub-Component Slot</option>
                  </select>
                </div>
              )}

              {targetBucket === 'used' && targetSubId === 'NEW_SUB' && (
                <div>
                  <label
                    htmlFor="new-subcomponent-label"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    New Sub-Component Label
                  </label>
                  <input
                    id="new-subcomponent-label"
                    type="text"
                    value={newSubLabel}
                    onChange={(e) => setNewSubLabel(e.target.value)}
                    placeholder="e.g. RECTIFIER-3, BATTERY-2"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
                  />
                </div>
              )}

              <div className={targetBucket === 'balance' ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="make-model-override"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Make & Model (Optional)
                </label>
                <input
                  id="make-model-override"
                  type="text"
                  value={makeModelValue}
                  onChange={(e) => setMakeModelValue(e.target.value)}
                  placeholder="e.g. Syrotech, Tejas, Exicom -ETSL HUPS 500 VA"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
                />
              </div>
            </div>

            {/* Automation Options */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={moveFromBalance}
                  onChange={(e) => setMoveFromBalance(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <ArrowRightLeft className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Move Balance → Used if matched</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncUsedQty}
                  onChange={(e) => setSyncUsedQty(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Auto-sync Used Qty</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateMakeModel}
                  onChange={(e) => setUpdateMakeModel(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4C6D]"
                />
                <span>Overwrite Make & Model</span>
              </label>
            </div>

            {isViewOnly && (
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 space-y-2">
                <p className="text-xs font-medium text-[#0B4C6D]">
                  View-Only Access: Submitting a scanned serial creates an Edit Request for Admin approval.
                </p>
                <input
                  type="text"
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Reason / field note for Admin review..."
                  aria-label="Reason for serial scan request"
                  className="w-full rounded-md border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-[#0B4C6D] focus:outline-none"
                />
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {/* Submit Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B4C6D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#093e59]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{submitButtonLabel}</span>
              </button>

              <div className="flex items-center gap-2">
                {editingOriginal && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOriginal(undefined);
                      setSerialValue('');
                      setScanPayload('');
                      setTargetLockedByUser(false);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onJumpToEditor(sheet.id, selectedRow?.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Row in Sheet</span>
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* Recent Scans Log */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recent Scans & Auto-Fills ({history.length})
            </h3>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Clear Log
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              Scanned or edited serial updates for this session will appear here.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {item.serial}
                      </span>
                      <span className="rounded bg-[#D6EEF8] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B4C6D]">
                        Row {item.srNo}
                        {item.componentLabel ? ` · ${item.componentLabel}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-600">{item.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleLoadForEdit({
                        serial: item.serial,
                        rowId: item.rowId,
                        bucket: item.bucket,
                        subComponentId: item.subComponentId,
                      })
                    }
                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right: Live Sheet Serial Slots & Quick Edit */}
      <section className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Sheet Serial Slots ({sheet.rows.length} Rows)
              </h2>
              <p className="text-xs text-slate-500">
                Click any slot to target a scan, or click Edit on any serial to update it.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={slotSearch}
                onChange={(e) => setSlotSearch(e.target.value)}
                placeholder="Search equipment or serial..."
                aria-label="Filter serial slots"
                className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B4C6D] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'empty', label: 'Empty Slots' },
                  { id: 'filled', label: 'Filled' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSlotFilter(f.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    slotFilter === f.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
          {filteredRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No rows match your slot filter.
            </div>
          ) : (
            filteredRows.map((row) => {
              const usedSerials = splitSerialLines(row.usedSerialNumber);
              const balSerials = splitSerialLines(row.balanceSerialNumber);
              const eff = resolveRowQuantities(row, sheet);
              const isSelected = selectedRow?.id === row.id;

              return (
                <div
                  key={row.id}
                  className={`p-3.5 transition-colors ${
                    isSelected ? 'bg-sky-50/40' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                          {row.srNo || '—'}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {row.description || 'Untitled Item'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                        <span>Scope: {eff.totalScope || '0'}</span>
                        <span>·</span>
                        <span>Used: {eff.usedQty || '0'}</span>
                        <span>·</span>
                        <span>Balance: {eff.balanceQty || '0'}</span>
                      </div>
                    </div>

                    {row.usedSubComponents.length === 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleTargetSlotForScan({
                            rowId: row.id,
                            bucket: 'used',
                            makeModel: row.usedMakeModel,
                          })
                        }
                        aria-label={`Target row ${row.srNo || row.id} for scan`}
                        className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#0B4C6D] hover:bg-sky-50"
                      >
                        Target Row
                      </button>
                    )}
                  </div>

                  {/* Nested Sub-Component Slots */}
                  {row.usedSubComponents.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {row.usedSubComponents.map((sub) => {
                        const hasSerial = Boolean(sub.serialNumber.trim());
                        const isTargetSub = isSelected && targetSubId === sub.id;
                        return (
                          <div
                            key={sub.id}
                            className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                              isTargetSub
                                ? 'border-[#0B4C6D] bg-[#D6EEF8]/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Layers className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                              <span className="font-semibold text-slate-700 shrink-0">
                                {sub.componentLabel}:
                              </span>
                              {hasSerial ? (
                                <span className="truncate font-mono text-[11px] font-bold text-slate-900">
                                  {sub.serialNumber}
                                </span>
                              ) : (
                                <span className="text-[11px] italic text-slate-400">
                                  Empty slot
                                </span>
                              )}
                            </div>

                            {hasSerial ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleLoadForEdit({
                                    serial: sub.serialNumber,
                                    rowId: row.id,
                                    bucket: 'used',
                                    subComponentId: sub.id,
                                    makeModel: sub.makeAndModel,
                                  })
                                }
                                aria-label={`Edit serial ${sub.serialNumber} in ${row.srNo} ${sub.componentLabel}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleTargetSlotForScan({
                                    rowId: row.id,
                                    bucket: 'used',
                                    subComponentId: sub.id,
                                    makeModel: sub.makeAndModel,
                                  })
                                }
                                aria-label={`Target ${row.srNo} ${sub.componentLabel} slot for scan`}
                                className="shrink-0 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#0B4C6D] hover:bg-sky-100"
                              >
                                Target Slot
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Flat Used Serials */}
                  {usedSerials.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {usedSerials.map((serial) => (
                        <button
                          key={`u_${serial}`}
                          type="button"
                          onClick={() =>
                            handleLoadForEdit({
                              serial,
                              rowId: row.id,
                              bucket: 'used',
                              makeModel: row.usedMakeModel,
                            })
                          }
                          aria-label={`Edit used serial ${serial} in row ${row.srNo}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-slate-800 hover:border-[#0B4C6D] hover:bg-sky-50/60"
                        >
                          <span>{serial}</span>
                          <Edit3 className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Balance Serials */}
                  {balSerials.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                        Balance Stock Serials (click to deploy or edit)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {balSerials.map((serial) => (
                          <button
                            key={`b_${serial}`}
                            type="button"
                            onClick={() => {
                              handleLoadForEdit({
                                serial,
                                rowId: row.id,
                                bucket: 'balance',
                                makeModel: row.balanceMakeModel,
                              });
                            }}
                            aria-label={`Edit or deploy balance serial ${serial} in row ${row.srNo}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 font-mono text-[11px] font-bold text-amber-900 hover:border-amber-400 hover:bg-amber-100/70"
                          >
                            <span>{serial}</span>
                            <Edit3 className="h-3 w-3 text-amber-600" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
