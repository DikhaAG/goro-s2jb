"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalDialog } from "@/components/ui/modal-dialog";

const CONFIRMATION_WORD = "HAPUS";

const formatCount = (value: number) => value.toLocaleString("id-ID");

/** Super Admin only: the button that opens the dialog for wiping the whole migration history. */
export function PurgeMigrationHistory() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[44px] px-3 py-1.5 bg-white hover:bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca] text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 focus-utility-ring cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden />
        <span>Hapus riwayat</span>
      </button>

      <ModalDialog open={open} onClose={() => setOpen(false)} title="Hapus semua riwayat migrasi">
        <PurgeDialogBody onDone={() => setOpen(false)} />
      </ModalDialog>
    </>
  );
}

function PurgeDialogBody({ onDone }: { onDone: () => void }) {
  const utils = trpc.useUtils();
  const summaryQuery = trpc.migration.getPurgeSummary.useQuery();
  const purge = trpc.migration.purgeHistory.useMutation();
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const hintId = useId();

  if (summaryQuery.isLoading) {
    return (
      <p role="status" className="text-sm text-[#475569]">
        Menghitung data yang akan dihapus...
      </p>
    );
  }

  if (summaryQuery.error || !summaryQuery.data) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-xl bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">
          {summaryQuery.error?.message ?? "Ringkasan riwayat migrasi tidak bisa dimuat."}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onDone}>
            Tutup
          </Button>
          <Button type="button" onClick={() => summaryQuery.refetch()} data-autofocus>
            Muat ulang
          </Button>
        </div>
      </div>
    );
  }

  const summary = summaryQuery.data;

  if (summary.batchCount === 0 || summary.activeBatchCount > 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[#1e293b]">
          {summary.batchCount === 0
            ? "Belum ada riwayat migrasi yang bisa dihapus."
            : `Masih ada ${formatCount(summary.activeBatchCount)} batch yang menunggu, berjalan, atau dijeda. Tunggu sampai selesai atau batalkan dulu, lalu buka dialog ini lagi.`}
        </p>
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onDone} data-autofocus>
            Tutup
          </Button>
        </div>
      </div>
    );
  }

  const confirmed = typed === CONFIRMATION_WORD;

  const handlePurge = async () => {
    try {
      const result = await purge.mutateAsync({ confirmation: CONFIRMATION_WORD });
      await Promise.all([
        utils.migration.listBatches.invalidate(),
        utils.migration.getActiveOrInterruptedBatch.invalidate(),
        utils.migration.getPurgeSummary.invalidate(),
      ]);
      toast.success(`${formatCount(result.deletedBatches)} batch migrasi dihapus.`);
      if (result.filesFailed > 0) {
        toast.warning(
          `${formatCount(result.filesFailed)} berkas sumber tidak bisa dihapus dari server. Riwayatnya sudah terhapus.`
        );
      }
      onDone();
    } catch {
      // The error stays visible in the dialog through purge.error.
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmed && !purge.isPending) void handlePurge();
      }}
    >
      <ul className="space-y-2 text-sm text-[#1e293b] list-disc pl-5">
        <li>
          {formatCount(summary.batchCount)} batch dan {formatCount(summary.errorLogCount)} baris log galat
          dihapus permanen.
        </li>
        {summary.sourceFileCount > 0 && (
          <li>
            {formatCount(summary.sourceFileCount)} berkas sumber di server ikut dihapus, jadi batch tidak bisa
            diunduh lagi.
          </li>
        )}
        {summary.linkedReviewCount > 0 && (
          <li>
            {formatCount(summary.linkedReviewCount)} ulasan hasil migrasi tetap tersimpan dan tetap dihitung di
            laporan. Ulasan itu hanya tidak lagi tertaut ke batch asalnya.
          </li>
        )}
      </ul>

      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-semibold text-[#0f172a]">
          Ketik {CONFIRMATION_WORD} untuk melanjutkan
        </label>
        <Input
          id={inputId}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={hintId}
          // Mounts after the summary loads, when showModal() has already placed focus elsewhere.
          autoFocus
        />
        <p id={hintId} className="text-xs text-[#475569]">
          Tindakan ini tidak bisa dibatalkan.
        </p>
      </div>

      {purge.error && (
        <p role="alert" className="rounded-xl bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">
          {purge.error.message}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone}>
          Batal
        </Button>
        {/* The shared destructive fill (#ef4444) gives white text only 3.76:1; #b91c1c reaches 6.47:1. */}
        <Button
          type="submit"
          variant="destructive"
          disabled={!confirmed || purge.isPending}
          className="bg-[#b91c1c] hover:bg-[#991b1b]"
        >
          {purge.isPending ? "Menghapus..." : "Hapus riwayat"}
        </Button>
      </div>
    </form>
  );
}
