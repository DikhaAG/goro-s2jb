"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { describeTargetBreakdown, type TargetBreakdown } from "@/lib/targetBreakdown";
import type { AchievementStatus } from "@/lib/achievementMath";

/** A real row from the report on screen, used as the worked example. */
export interface MethodExample {
  posisiLabel: string;
  breakdown: TargetBreakdown;
  ulp: {
    name: string;
    realization: number;
    target: number;
    percentage: number;
    status: AchievementStatus;
  } | null;
}

interface ReportMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  example: MethodExample | null;
}

const formatNumber = (n: number) => n.toLocaleString("id-ID");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-[#0f172a]">{title}</h3>
      <div className="space-y-2 text-[13px] leading-relaxed text-[#334155]">{children}</div>
    </section>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-[#f0f3ff] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[#0f172a]">
      {children}
    </p>
  );
}

/**
 * Explains every rule behind the Laporan Capaian figures, in the order a manager checks them.
 * Each statement mirrors code: achievementReport.ts (counting, targets, cumulative),
 * achievementMath.ts (percentage, status), spreadsheet.ts and evidenceIntake.ts (entry dates).
 */
export function ReportMethodModal({ isOpen, onClose, example }: ReportMethodModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/50 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-method-title"
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] px-4 py-4 sm:px-6">
          <div>
            <h2 id="report-method-title" className="text-base font-semibold text-[#0f172a]">
              Cara kerja perhitungan
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Setiap angka di halaman ini dihitung ulang dari data entri dan Kalender Target setiap kali halaman
              dibuka atau ada data baru.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup penjelasan perhitungan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#0f172a] focus-utility-ring cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
          <Section title="1. Apa yang dihitung sebagai realisasi">
            <p>
              Satu entri rating berstatus <strong className="font-semibold text-[#0f172a]">Disetujui</strong> dihitung
              sebagai 1 realisasi untuk ULP-nya. Entri yang masih Menunggu, Perlu Triase, atau Ditolak belum dihitung.
              Entri bisa disetujui otomatis oleh verifikasi eviden atau secara manual oleh operator. Begitu disetujui,
              angka di halaman ini ikut bertambah.
            </p>
          </Section>

          <Section title="2. Tanggal yang dipakai">
            <p>Entri dihitung pada tanggal entrinya menurut waktu WIB, dari pukul 00.00 sampai 23.59.</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Entri dari formulir Entri Eviden: tanggal entri adalah saat formulir dikirim ke server. Petugas tidak
                bisa mengubahnya.
              </li>
              <li>
                Entri dari migrasi berkas: kolom Tanggal Masuk dengan format DD/MM/YYYY. Jika kolom itu kosong, sistem
                memakai tanggal di kolom Timestamp.
              </li>
              <li>
                Tanggal entri tidak boleh melewati waktu sekarang. Baris migrasi yang tanggalnya kosong, tidak terbaca,
                atau di masa depan, serta baris dengan ULP yang tidak terdaftar, ditolak dan dicatat di log galat
                migrasi. Baris itu tidak ikut dihitung.
              </li>
            </ul>
          </Section>

          <Section title="3. Target harian per ULP">
            <div className="overflow-hidden rounded-xl border border-[#e2e8f0]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f8fafc] text-[#475569]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Tanggal
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Target per ULP
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9] text-[#0f172a]">
                  <tr>
                    <td className="px-3 py-2">Diatur di Kalender Target</td>
                    <td className="px-3 py-2 text-right">Nilai di kalender</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2">Belum diatur, Senin s.d. Jumat</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">50</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2">Belum diatur, Sabtu atau Minggu</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">20</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              Target berlaku sama untuk setiap ULP. Target 0 di kalender berarti tidak ada target hari itu. Hari libur
              nasional tidak berubah otomatis, jadi atur lewat Kalender Target. Target untuk tanggal yang sudah lewat
              dikunci, sehingga laporan bulan lalu tidak berubah.
            </p>
          </Section>

          <Section title="4. Laporan Harian">
            <Formula>
              Realisasi harian = jumlah entri Disetujui pada tanggal itu
              <br />% harian = realisasi harian ÷ target harian × 100
            </Formula>
          </Section>

          <Section title="5. Laporan Bulanan">
            <Formula>
              Target kumulatif = jumlah target harian dari tanggal 1 sampai tanggal yang dipilih
              <br />
              Realisasi kumulatif = jumlah entri Disetujui dari tanggal 1 sampai tanggal yang dipilih
              <br />% kumulatif = realisasi kumulatif ÷ target kumulatif × 100
            </Formula>
            <p>
              Hitungan kumulatif mulai lagi dari nol setiap tanggal 1. Data bulan atau tahun lain, termasuk data hasil
              migrasi, tetap tersimpan tetapi tidak ikut dihitung di bulan yang sedang dilihat.
            </p>
          </Section>

          <Section title="6. Status TERCAPAI">
            <p>
              TERCAPAI jika realisasi sama dengan atau lebih besar dari target. Selain itu TIDAK TERCAPAI, termasuk
              saat targetnya 0. Persentase ditampilkan dengan satu angka desimal, sedangkan status dibandingkan dari
              jumlah aslinya. Contohnya, realisasi 1.999 dari target 2.000 tampil sebagai 100.0% tetapi tetap TIDAK
              TERCAPAI.
            </p>
          </Section>

          <Section title="7. Subtotal UP3 dan Total UID S2JB">
            <p>
              Subtotal menjumlahkan target dan realisasi semua ULP di UP3 itu, lalu persentasenya dihitung dari jumlah
              tersebut, bukan dari rata-rata persentase ULP. Total UID S2JB dihitung dengan cara yang sama untuk semua
              ULP yang tampil.
            </p>
          </Section>

          <Section title="8. Filter">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Laporan Bulanan: tanggal yang dipilih menjadi batas akhir kumulatif. Saat halaman dibuka, tanggalnya
                hari ini, jadi yang tampil adalah bulan berjalan.
              </li>
              <li>Laporan Harian: hanya entri pada tanggal yang dipilih.</li>
              <li>Filter UP3: hanya ULP yang terdaftar di bawah UP3 tersebut pada data master unit.</li>
              <li>Tanggal tidak bisa dipilih melewati hari ini.</li>
              <li>
                Pencarian dan tombol Tercapai atau Tidak Tercapai di atas tabel hanya menyaring baris yang tampil.
                Baris total ikut menyesuaikan dan berganti label menjadi TOTAL HASIL FILTER.
              </li>
            </ul>
          </Section>

          {example && (
            <Section title={`9. Contoh dari data ${example.posisiLabel}`}>
              <Formula>
                Target kumulatif per ULP = {describeTargetBreakdown(example.breakdown)}
                {example.ulp && (
                  <>
                    <br />
                    {example.ulp.name}: {formatNumber(example.ulp.realization)} ÷ {formatNumber(example.ulp.target)} ×
                    100 = {example.ulp.percentage.toFixed(1)}%, {example.ulp.status}
                  </>
                )}
              </Formula>
              <p>Angka ini diambil dari laporan yang sedang tampil, jadi bisa dicocokkan langsung dengan tabel.</p>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
