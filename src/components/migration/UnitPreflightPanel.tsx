"use client";

import { CheckCircle2, Loader2, MapPinOff } from "lucide-react";
import type { UnitGapSummary } from "@/lib/migrationUnitGaps";
import { UnitGapList } from "./UnitGapList";

interface UnitPreflightPanelProps {
  summary: UnitGapSummary & { scannedRows: number };
  isSuperAdmin: boolean;
  isRescanning: boolean;
  isStarting: boolean;
  onRescan: () => void;
  onStart: () => void;
  onCancel: () => void;
}

/** Shown between upload and import when the file names units that are not in master data yet. */
export function UnitPreflightPanel({
  summary,
  isSuperAdmin,
  isRescanning,
  isStarting,
  onRescan,
  onStart,
  onCancel,
}: UnitPreflightPanelProps) {
  const busy = isRescanning || isStarting;
  const allRegistered = summary.totalRows === 0;

  return (
    <section aria-labelledby="unit-preflight-title" className="space-y-3 rounded-2xl border border-[#fed7aa] bg-[#fff7ed] p-4">
      <div className="flex items-start gap-2.5">
        {allRegistered ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" aria-hidden />
        ) : (
          <MapPinOff className="mt-0.5 h-4 w-4 shrink-0 text-[#c2410c]" aria-hidden />
        )}
        <div aria-live="polite">
          <h3 id="unit-preflight-title" className="text-sm font-bold text-[#0f172a]">
            {allRegistered
              ? `Semua unit di berkas ini sudah terdaftar (${summary.scannedRows.toLocaleString("id-ID")} baris)`
              : `${summary.totalRows.toLocaleString("id-ID")} dari ${summary.scannedRows.toLocaleString("id-ID")} baris memakai unit yang belum terdaftar`}
          </h3>
          {!allRegistered && (
            <p className="mt-0.5 text-xs text-[#7c2d12]">
              Tambahkan unitnya dulu lalu periksa ulang, atau mulai impor sekarang. Baris dengan unit yang belum
              terdaftar akan ditahan dan bisa diimpor nanti dari riwayat batch tanpa mengunggah ulang berkas.
            </p>
          )}
        </div>
      </div>

      {!allRegistered && <UnitGapList gaps={summary.gaps} isSuperAdmin={isSuperAdmin} />}

      <div className="flex flex-col-reverse gap-2 border-t border-[#fde3c8] pt-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="min-h-[44px] rounded-xl px-4 text-xs font-bold text-[#334155] hover:bg-[#ffedd5] disabled:opacity-50 focus-utility-ring cursor-pointer"
        >
          Batalkan impor
        </button>
        {!allRegistered && (
          <button
            type="button"
            onClick={onRescan}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#cbd5e1] bg-white px-4 text-xs font-bold text-[#334155] hover:bg-[#f1f5f9] disabled:opacity-50 focus-utility-ring cursor-pointer"
          >
            {isRescanning && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {isRescanning ? "Memeriksa..." : "Periksa ulang unit"}
          </button>
        )}
        <button
          type="button"
          onClick={onStart}
          disabled={busy}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#006877] px-4 text-xs font-bold text-white hover:bg-[#004e5a] disabled:opacity-60 focus-utility-ring cursor-pointer"
        >
          {isStarting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          {isStarting
            ? "Memulai impor..."
            : allRegistered
              ? "Mulai impor"
              : `Mulai impor, tahan ${summary.totalRows.toLocaleString("id-ID")} baris`}
        </button>
      </div>
    </section>
  );
}
