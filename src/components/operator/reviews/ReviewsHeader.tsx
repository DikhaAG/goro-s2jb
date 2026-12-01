import Link from "next/link";
import { Download, FilePlus, FolderKanban, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReviewsHeaderProps {
  /** False hides "Entri Baru" for roles that /intake would turn away. */
  canCreateEntry: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onExportPage: () => void;
  onPurgeAll: () => void;
}

export function ReviewsHeader({
  canCreateEntry,
  isRefreshing,
  onRefresh,
  onExportPage,
  onPurgeAll,
}: ReviewsHeaderProps) {
  return (
    <div className="rounded-2xl p-5 sm:p-6 lg:p-8 bg-white border border-[#e2e8f0] shadow-xs relative overflow-hidden">
      <div className="flex flex-col 2xl:flex-row 2xl:items-start justify-between gap-5">
        <div className="min-w-0 flex-1 space-y-2 max-w-3xl">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] flex items-start sm:items-center gap-2.5">
            <FolderKanban className="w-6 h-6 text-[#00A3E0] shrink-0 mt-0.5 sm:mt-0" />
            <span>Triase &amp; Data Ulasan</span>
          </h1>

          <p className="text-xs sm:text-sm text-[#64748b] leading-relaxed">
            Setujui atau tolak ulasan setelah mencocokkan nama pengulas dengan tangkapan layarnya. Unit UP3/ULP yang salah bisa diperbaiki dari detail ulasan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full 2xl:w-auto 2xl:max-w-xl 2xl:justify-end min-w-0">
          {/* Refresh Button */}
          <Button
            type="button"
            variant="outline"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Segarkan Data Tabel"
            className="gap-2 text-xs font-semibold text-[#334155] rounded-xl shadow-xs shrink-0"
          >
            <RefreshCw
              className={cn("w-4 h-4 text-[#006877]", isRefreshing && "animate-spin")}
            />
            <span>Segarkan</span>
          </Button>

          {/* Export Current Page Button */}
          <Button
            type="button"
            variant="outline"
            onClick={onExportPage}
            title="Ekspor ulasan pada halaman saat ini ke CSV"
            className="gap-2 text-xs font-semibold text-[#334155] rounded-xl shadow-xs shrink-0"
          >
            <Download className="w-4 h-4 text-[#64748b]" />
            <span>Ekspor CSV</span>
          </Button>

          {/* Purge All Reviews Button */}
          <Button
            type="button"
            variant="outline"
            onClick={onPurgeAll}
            title="Hapus atau tolak seluruh data ulasan sekaligus"
            className="gap-2 px-3.5 text-xs font-semibold rounded-xl shadow-xs shrink-0 bg-[#fef2f2] border-[#fecaca] hover:bg-[#fee2e2] text-[#b91c1c]"
          >
            <Trash2 className="w-4 h-4 text-[#dc2626]" />
            <span className="hidden xl:inline">Hapus Seluruh Data</span>
            <span className="inline xl:hidden">Hapus Semua</span>
          </Button>

          {canCreateEntry && (
            <Link
              href="/intake"
              className="min-h-[44px] h-11 px-4 rounded-xl bg-[#006877] hover:bg-[#004e5a] text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer focus-utility-ring shadow-xs shrink-0"
            >
              <FilePlus className="w-4 h-4" />
              <span>Entri Baru</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
