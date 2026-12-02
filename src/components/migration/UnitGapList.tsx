"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink } from "lucide-react";
import { formatRowRanges, type UnitGap } from "@/lib/migrationUnitGaps";

const VISIBLE_GAPS = 5;

function gapTitle(gap: UnitGap): string {
  return gap.up3Name ? `${gap.up3Name} / ${gap.ulpName}` : gap.ulpName;
}

function statusSentence(gap: UnitGap): string {
  if (gap.status === "ULP_ADDED_SINCE") return `${gap.ulpName} sudah terdaftar. Barisnya siap diimpor.`;
  if (gap.status === "ULP_MISSING") return `${gap.registeredUp3?.name ?? gap.up3Name} sudah terdaftar, ${gap.ulpName} belum.`;
  if (!gap.up3Name) return `${gap.ulpName} belum terdaftar, dan kolom UP3 di berkas kosong.`;
  return `${gap.up3Name} dan ${gap.ulpName} sama-sama belum terdaftar.`;
}

/** Deep link that opens the right add form on /units, already filled with the file's names. */
function addUnitHref(gap: UnitGap): string | null {
  if (gap.status === "ULP_ADDED_SINCE") return null;
  if (gap.status === "ULP_MISSING" && gap.registeredUp3) {
    return `/units?${new URLSearchParams({ tambah: "ulp", up3: gap.registeredUp3.id, nama: gap.ulpName })}`;
  }
  if (!gap.up3Name) return null;
  return `/units?${new URLSearchParams({ tambah: "up3", nama: gap.up3Name, ulp: gap.ulpName })}`;
}

function addUnitLabel(gap: UnitGap): string {
  return gap.status === "ULP_MISSING" ? `Tambah ${gap.ulpName}` : `Tambah ${gap.up3Name} lalu ULP-nya`;
}

/** Plain text a Pegawai can paste into a chat to the Super Admin. */
function requestText(gaps: readonly UnitGap[]): string {
  const lines = gaps
    .filter((gap) => gap.status !== "ULP_ADDED_SINCE")
    .map((gap) => {
      const up3 = gap.status === "UP3_AND_ULP_MISSING" && gap.up3Name ? `${gap.up3Name} (UP3 baru)` : gap.up3Name;
      return `- ${up3 ? `${up3} / ` : ""}${gap.ulpName}: ${gap.rowCount.toLocaleString("id-ID")} baris`;
    });
  return ["Mohon tambahkan unit berikut di Manajemen Unit GORO agar baris migrasinya bisa diimpor:", ...lines].join("\n");
}

interface UnitGapListProps {
  gaps: readonly UnitGap[];
  isSuperAdmin: boolean;
}

/** One card per missing unit, with the fix each role can make. */
export function UnitGapList({ gaps, isSuperAdmin }: UnitGapListProps) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);

  const pending = gaps.filter((gap) => gap.status !== "ULP_ADDED_SINCE");
  const visible = showAll ? gaps : gaps.slice(0, VISIBLE_GAPS);

  const copyRequest = async () => {
    await navigator.clipboard.writeText(requestText(gaps));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {visible.map((gap) => {
          const href = isSuperAdmin ? addUnitHref(gap) : null;
          const ready = gap.status === "ULP_ADDED_SINCE";
          return (
            <li
              key={`${gap.up3Name}|${gap.ulpName}`}
              className="flex flex-col gap-3 rounded-xl border border-[#fde3c8] bg-white p-3.5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1 text-xs">
                <p className="break-words text-sm font-semibold text-[#0f172a]">{gapTitle(gap)}</p>
                <p className={ready ? "font-semibold text-[#15803d]" : "text-[#334155]"}>{statusSentence(gap)}</p>
                <p className="text-[#475569]">
                  <span className="font-semibold text-[#0f172a]">{gap.rowCount.toLocaleString("id-ID")} baris</span>
                  {": "}
                  <span className="font-mono">{formatRowRanges(gap.rowRanges)}</span>
                </p>
                {gap.similarUlps.length > 0 && (
                  <p className="text-[#475569]">
                    Nama yang mirip sudah terdaftar:{" "}
                    {gap.similarUlps.map((ulp, i) => (
                      <span key={ulp.name}>
                        {i > 0 && ", "}
                        <span className="font-semibold text-[#0f172a]">{ulp.name}</span>
                        {ulp.up3Name && ` (${ulp.up3Name})`}
                      </span>
                    ))}
                    . Kalau itu yang dimaksud, perbaiki nama ULP di berkas, tidak perlu menambah unit baru.
                  </p>
                )}
              </div>

              {href && (
                // New tab, so the migration page keeps its state while the unit is added.
                <Link
                  href={href}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-white px-3.5 text-xs font-bold text-[#006877] hover:bg-[#f0f3ff] focus-utility-ring"
                >
                  {addUnitLabel(gap)}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">(membuka tab baru)</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {gaps.length > VISIBLE_GAPS && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="min-h-[44px] text-xs font-bold text-[#006877] hover:underline focus-utility-ring cursor-pointer"
        >
          {showAll ? "Tampilkan lebih sedikit" : `Tampilkan semua ${gaps.length} unit`}
        </button>
      )}

      {!isSuperAdmin && pending.length > 0 && (
        <div className="flex flex-col gap-2 pt-1 text-xs text-[#7c2d12] sm:flex-row sm:items-center sm:justify-between">
          <p>Hanya Super Admin yang bisa menambah unit. Salin daftarnya lalu kirimkan ke Super Admin.</p>
          <button
            type="button"
            onClick={() => void copyRequest()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] bg-white px-3.5 font-bold text-[#334155] hover:bg-[#f1f5f9] focus-utility-ring cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#16a34a]" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            <span aria-live="polite">{copied ? "Daftar tersalin" : "Salin daftar unit"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
