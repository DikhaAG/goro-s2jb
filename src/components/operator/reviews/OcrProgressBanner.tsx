import { RefreshCw } from "lucide-react";

interface OcrProgressBannerProps {
  activeCount: number;
  onShowProcessing: () => void;
}

/** Shown while the background OCR worker still has rows in flight. */
export function OcrProgressBanner({ activeCount, onShowProcessing }: OcrProgressBannerProps) {
  if (activeCount <= 0) return null;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#f0f9ff] border border-[#00a2b9]/30 rounded-2xl shadow-xs text-[#0f172a] animate-in fade-in duration-200">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#00a2b9]/10 text-[#006877] flex items-center justify-center shrink-0 border border-[#00a2b9]/20">
          <RefreshCw className="w-5 h-5 text-[#006877] animate-spin" />
        </div>
        <div>
          <div className="text-xs font-bold text-[#0f172a]">
            OCR sedang membaca {activeCount.toLocaleString("id-ID")} tangkapan layar
          </div>
          <p className="text-xs text-[#475569] mt-0.5">
            Gambar diunduh dari Google Drive lalu dibaca teksnya. Status di tabel diperbarui sendiri, tidak perlu menyegarkan halaman.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onShowProcessing}
        className="text-xs font-semibold text-[#006877] hover:underline self-start sm:self-auto cursor-pointer"
      >
        Tampilkan yang sedang diproses
      </button>
    </div>
  );
}
