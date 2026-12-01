"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertCircle, Loader2, Network } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { UnitTable } from "./UnitTable";
import { DeleteUnitConfirm, UlpForm, Up3Form } from "./UnitForms";
import { toUnitRows, type UnitDialog, type UnitRow } from "./unitRows";

function dialogTitle(dialog: UnitDialog): string {
  if (dialog.type === "delete") return `Hapus ${dialog.row.name}?`;
  if (dialog.type === "up3") return dialog.row ? `Ubah ${dialog.row.name}` : "Tambah UP3";
  return dialog.row ? `Ubah ${dialog.row.name}` : "Tambah ULP";
}

export function UnitManagement() {
  const unitsQuery = trpc.unit.list.useQuery();
  const [dialog, setDialog] = useState<UnitDialog | null>(null);

  const up3s = useMemo(() => unitsQuery.data?.up3s ?? [], [unitsQuery.data]);
  const rows = useMemo(() => toUnitRows(up3s), [up3s]);

  const closeDialog = useCallback(() => setDialog(null), []);
  const onAddUlp = useCallback((up3: UnitRow) => setDialog({ type: "ulp", up3Id: up3.id }), []);
  const onEditUnit = useCallback(
    (row: UnitRow) => setDialog(row.kind === "UP3" ? { type: "up3", row } : { type: "ulp", row }),
    []
  );
  const onDeleteUnit = useCallback((row: UnitRow) => setDialog({ type: "delete", row }), []);

  const hasUp3 = up3s.length > 0;

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-4 border-b border-[#e2e8f0] pb-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-xl font-semibold text-[#0f172a]">Manajemen Unit</h1>
          <p className="mt-1 text-sm text-[#64748b]">
            Master data UP3 dan ULP di bawah UID S2JB. ULP baru harus ada di sini sebelum barisnya bisa diimpor lewat
            Migrasi atau dipilih saat menautkan petugas.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setDialog({ type: "up3" })}>
            Tambah UP3
          </Button>
          {/* Adding a ULP is the frequent job (every new office before an import), so it holds the one primary fill. */}
          <Button onClick={() => setDialog({ type: "ulp" })} disabled={!hasUp3}>
            Tambah ULP
          </Button>
        </div>
      </header>

      {unitsQuery.isPending ? (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#475569]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Memuat daftar UP3 dan ULP...
        </div>
      ) : unitsQuery.isError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl bg-[#fef2f2] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-sm text-[#b91c1c]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" aria-hidden />
            <span>Daftar unit gagal dimuat: {unitsQuery.error.message}</span>
          </div>
          <Button variant="outline" onClick={() => void unitsQuery.refetch()} disabled={unitsQuery.isFetching}>
            {unitsQuery.isFetching ? "Memuat ulang..." : "Coba lagi"}
          </Button>
        </div>
      ) : !hasUp3 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#cbd5e1] bg-white p-6">
          <Network className="h-6 w-6 text-[#00a2b9]" aria-hidden />
          <div>
            <p className="font-semibold text-[#0f172a]">Belum ada UP3</p>
            <p className="mt-1 text-sm text-[#64748b]">
              Tambah UP3 lebih dulu, lalu ULP di bawahnya. Tanpa unit, petugas tidak bisa mengirim eviden dan impor
              spreadsheet menolak semua baris.
            </p>
          </div>
          <Button onClick={() => setDialog({ type: "up3" })}>Tambah UP3 pertama</Button>
        </div>
      ) : (
        <UnitTable rows={rows} onAddUlp={onAddUlp} onEditUnit={onEditUnit} onDeleteUnit={onDeleteUnit} />
      )}

      <ModalDialog
        open={dialog !== null}
        onClose={closeDialog}
        title={dialog ? dialogTitle(dialog) : ""}
        description={
          dialog?.type === "ulp" && !dialog.row
            ? "Kode dan nama disimpan dalam huruf kapital."
            : undefined
        }
      >
        {dialog?.type === "up3" && <Up3Form row={dialog.row} up3s={up3s} onDone={closeDialog} />}
        {dialog?.type === "ulp" && <UlpForm row={dialog.row} up3Id={dialog.up3Id} up3s={up3s} onDone={closeDialog} />}
        {dialog?.type === "delete" && <DeleteUnitConfirm row={dialog.row} onDone={closeDialog} />}
      </ModalDialog>
    </div>
  );
}
