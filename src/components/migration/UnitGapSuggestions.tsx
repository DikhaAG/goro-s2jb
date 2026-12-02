"use client";

import { Loader2, MapPinOff } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { UnitGapList } from "./UnitGapList";

interface UnitGapSuggestionsProps {
  batchId: string;
  /** Off while the batch is still running, since rows keep arriving. */
  enabled: boolean;
}

/** Rows a finished batch held back for an unregistered unit, and the button that brings them in. */
export function UnitGapSuggestions({ batchId, enabled }: UnitGapSuggestionsProps) {
  const utils = trpc.useUtils();
  const sessionQuery = trpc.auth.getSession.useQuery();
  const gapsQuery = trpc.migration.getUnitGapSummary.useQuery(
    { batchId },
    // Coming back from the /units tab should mark the unit ready without a reload.
    { enabled: enabled && Boolean(batchId), refetchOnWindowFocus: true }
  );

  const importHeld = trpc.migration.importHeldRows.useMutation({
    onSuccess: async (result) => {
      const parts = [`${result.imported.toLocaleString("id-ID")} baris diimpor`];
      if (result.duplicates > 0) parts.push(`${result.duplicates.toLocaleString("id-ID")} ternyata duplikat`);
      if (result.stillHeld > 0) parts.push(`${result.stillHeld.toLocaleString("id-ID")} masih tertahan`);
      toast.success(`${parts.join(", ")}.`);
      await Promise.all([
        utils.migration.getUnitGapSummary.invalidate({ batchId }),
        utils.migration.getBatchStatus.invalidate({ batchId }),
        utils.migration.getBatchErrorLogs.invalidate(),
        utils.migration.getBatchDetails.invalidate(),
        utils.migration.listBatches.invalidate(),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  if (!enabled) return null;

  if (gapsQuery.isPending) {
    return (
      <div role="status" className="flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white p-3 text-xs text-[#475569]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        Memeriksa baris yang tertahan...
      </div>
    );
  }

  if (gapsQuery.isError) {
    return (
      <div role="alert" className="flex flex-col gap-2 rounded-xl bg-[#fef2f2] p-3 text-xs text-[#b91c1c] sm:flex-row sm:items-center sm:justify-between">
        <span>Daftar baris tertahan gagal dimuat: {gapsQuery.error.message}</span>
        <button
          type="button"
          onClick={() => void gapsQuery.refetch()}
          disabled={gapsQuery.isFetching}
          className="min-h-[44px] rounded-xl border border-[#fecaca] bg-white px-3 font-bold text-[#b91c1c] hover:bg-[#fff5f5] disabled:opacity-50 focus-utility-ring cursor-pointer"
        >
          {gapsQuery.isFetching ? "Memuat ulang..." : "Coba lagi"}
        </button>
      </div>
    );
  }

  const { totalRows, gaps } = gapsQuery.data;
  if (totalRows === 0) return null;

  const readyRows = gaps
    .filter((gap) => gap.status === "ULP_ADDED_SINCE")
    .reduce((sum, gap) => sum + gap.rowCount, 0);

  return (
    <section aria-labelledby={`unit-gaps-${batchId}`} className="space-y-3 rounded-2xl border border-[#fed7aa] bg-[#fff7ed] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <MapPinOff className="mt-0.5 h-4 w-4 shrink-0 text-[#c2410c]" aria-hidden />
          <div>
            <h4 id={`unit-gaps-${batchId}`} className="text-sm font-bold text-[#0f172a]">
              {totalRows.toLocaleString("id-ID")} baris tertahan karena unitnya belum terdaftar
            </h4>
            <p className="mt-0.5 text-xs text-[#7c2d12]">
              Baris ini belum dimasukkan supaya ulasannya tidak tercatat di ULP lain. Setelah unitnya ditambahkan,
              impor dari sini tanpa mengunggah ulang berkas.
            </p>
          </div>
        </div>

        {readyRows > 0 && (
          // The one primary action in this card: it moves real rows into the review list.
          <button
            type="button"
            onClick={() => importHeld.mutate({ batchId })}
            disabled={importHeld.isPending}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#006877] px-4 text-xs font-bold text-white hover:bg-[#004e5a] disabled:opacity-60 focus-utility-ring cursor-pointer"
          >
            {importHeld.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {importHeld.isPending
              ? "Mengimpor baris tertahan..."
              : `Impor ${readyRows.toLocaleString("id-ID")} baris yang unitnya sudah ada`}
          </button>
        )}
      </div>

      <UnitGapList gaps={gaps} isSuperAdmin={sessionQuery.data?.role === "SUPER_ADMIN"} />
    </section>
  );
}
