"use client";

import React from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAppForm } from "@/components/forms/appForm";
import { Button } from "@/components/ui/button";
import {
  ulpInputSchema,
  up3InputSchema,
  type UlpFormValues,
  type Up3FormValues,
} from "@/lib/validators/unit";
import { describeUnitUsage, normalizeUnitCode, normalizeUnitName, ulpLookupKey } from "@/lib/unitNames";
import { unitUsageParts, type UnitRow, type Up3Item } from "./unitRows";

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Gagal menyimpan. Coba lagi.";
}

interface FormActionsProps {
  onCancel: () => void;
  children: React.ReactNode;
}

function FormActions({ onCancel, children }: FormActionsProps) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" onClick={onCancel}>
        Batal
      </Button>
      {children}
    </div>
  );
}

interface Up3FormProps {
  /** Present when editing. */
  row?: UnitRow;
  /** Name carried over from a migration that skipped rows for this UP3. */
  defaultName?: string;
  up3s: readonly Up3Item[];
  onDone: () => void;
  /** Runs instead of onDone after a create, with the new UP3's id. */
  onCreated?: (up3Id: string) => void;
}

export function Up3Form({ row, defaultName, up3s, onDone, onCreated }: Up3FormProps) {
  const utils = trpc.useUtils();
  const createUp3 = trpc.unit.createUp3.useMutation();
  const updateUp3 = trpc.unit.updateUp3.useMutation();
  const createdId = React.useRef<string | null>(null);

  const form = useAppForm({
    defaultValues: { code: row?.code ?? "", name: row?.name ?? defaultName ?? "" } satisfies Up3FormValues,
    validators: {
      onChange: up3InputSchema,
      // The server has the final word on uniqueness; its refusal lands in the form's error map, not a toast.
      onSubmitAsync: async ({ value }) => {
        try {
          if (row) await updateUp3.mutateAsync({ id: row.id, ...value });
          else createdId.current = (await createUp3.mutateAsync(value)).id;
          return undefined;
        } catch (error) {
          return messageOf(error);
        }
      },
    },
    onSubmit: async ({ value }) => {
      await utils.unit.list.invalidate();
      toast.success(`${normalizeUnitName(value.name)} ${row ? "diperbarui" : "ditambahkan"}.`);
      if (createdId.current && onCreated) onCreated(createdId.current);
      else onDone();
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.AppForm>
        <form.SubmitError />
      </form.AppForm>

      <form.AppField
        name="code"
        validators={{
          onChange: ({ value }) => {
            const code = normalizeUnitCode(value);
            const owner = up3s.find((up3) => up3.code === code && up3.id !== row?.id);
            return owner ? `Kode ${code} sudah dipakai ${owner.name}` : undefined;
          },
        }}
      >
        {(field) => (
          <field.TextField label="Kode UP3" placeholder="UP3_XXX" uppercase autoFocus hint="Contoh: UP3_PLG" />
        )}
      </form.AppField>

      <form.AppField
        name="name"
        validators={{
          onChange: ({ value }) => {
            const name = normalizeUnitName(value);
            const owner = up3s.find((up3) => up3.name === name && up3.id !== row?.id);
            return owner ? `Nama ini sudah dipakai ${owner.code}` : undefined;
          },
        }}
      >
        {(field) => <field.TextField label="Nama UP3" placeholder="UP3 ..." uppercase hint="Contoh: UP3 PALEMBANG" />}
      </form.AppField>

      <FormActions onCancel={onDone}>
        <form.AppForm>
          <form.SubmitButton label={row ? "Simpan perubahan" : "Tambah UP3"} pendingLabel="Menyimpan..." />
        </form.AppForm>
      </FormActions>
    </form>
  );
}

interface UlpFormProps {
  row?: UnitRow;
  /** Preselected parent when the form opens from a UP3 row. */
  up3Id?: string;
  /** Name carried over from a migration that skipped rows for this ULP. */
  defaultName?: string;
  up3s: readonly Up3Item[];
  onDone: () => void;
}

export function UlpForm({ row, up3Id, defaultName, up3s, onDone }: UlpFormProps) {
  const utils = trpc.useUtils();
  const createUlp = trpc.unit.createUlp.useMutation();
  const updateUlp = trpc.unit.updateUlp.useMutation();

  const allUlps = up3s.flatMap((up3) => up3.ulps);
  // Reviews and users store the UP3 beside the ULP, so the server refuses to move a ULP that is in use.
  const moveBlockedBy = row ? describeUnitUsage([[row.userCount, "pengguna"], [row.reviewCount, "ulasan"]]) : "";

  const form = useAppForm({
    defaultValues: {
      code: row?.code ?? "",
      name: row?.name ?? defaultName ?? "",
      up3Id: row?.up3Id ?? up3Id ?? "",
    } satisfies UlpFormValues,
    validators: {
      onChange: ulpInputSchema,
      onSubmitAsync: async ({ value }) => {
        try {
          if (row) await updateUlp.mutateAsync({ id: row.id, ...value });
          else await createUlp.mutateAsync(value);
          return undefined;
        } catch (error) {
          return messageOf(error);
        }
      },
    },
    onSubmit: async ({ value }) => {
      await utils.unit.list.invalidate();
      toast.success(`${normalizeUnitName(value.name)} ${row ? "diperbarui" : "ditambahkan"}.`);
      onDone();
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.AppForm>
        <form.SubmitError />
      </form.AppForm>

      <form.AppField name="up3Id">
        {(field) => (
          <field.SelectField
            label="UP3 induk"
            placeholder="Pilih UP3"
            options={up3s.map((up3) => ({ value: up3.id, label: `${up3.name} (${up3.code})` }))}
            disabled={Boolean(moveBlockedBy)}
            hint={moveBlockedBy ? `Tidak bisa dipindah: dipakai ${moveBlockedBy}.` : undefined}
          />
        )}
      </form.AppField>

      <form.AppField
        name="code"
        validators={{
          onChange: ({ value }) => {
            const code = normalizeUnitCode(value);
            const owner = allUlps.find((ulp) => ulp.code === code && ulp.id !== row?.id);
            return owner ? `Kode ${code} sudah dipakai ${owner.name}` : undefined;
          },
        }}
      >
        {(field) => (
          <field.TextField label="Kode ULP" placeholder="ULP_XXX" uppercase autoFocus={!up3Id || Boolean(defaultName)} hint="Contoh: ULP_RIV" />
        )}
      </form.AppField>

      <form.AppField
        name="name"
        validators={{
          onChange: ({ value }) => {
            const key = ulpLookupKey(value);
            if (!key) return undefined;
            const owner = allUlps.find((ulp) => ulpLookupKey(ulp.name) === key && ulp.id !== row?.id);
            return owner ? `Impor spreadsheet akan menganggap nama ini sama dengan ${owner.name}` : undefined;
          },
        }}
      >
        {(field) => (
          <field.TextField
            label="Nama ULP"
            placeholder="ULP ..."
            uppercase
            autoFocus={Boolean(up3Id) && !defaultName}
            hint={
              row
                ? "Migrasi mencocokkan ULP lewat nama ini. Spreadsheet yang masih memakai nama lama tidak akan cocok lagi."
                : "Tulis sama persis dengan kolom ULP di spreadsheet, contoh: ULP RIVAI"
            }
          />
        )}
      </form.AppField>

      <FormActions onCancel={onDone}>
        <form.AppForm>
          <form.SubmitButton label={row ? "Simpan perubahan" : "Tambah ULP"} pendingLabel="Menyimpan..." />
        </form.AppForm>
      </FormActions>
    </form>
  );
}

interface DeleteUnitConfirmProps {
  row: UnitRow;
  onDone: () => void;
}

export function DeleteUnitConfirm({ row, onDone }: DeleteUnitConfirmProps) {
  const utils = trpc.useUtils();
  const deleteUp3 = trpc.unit.deleteUp3.useMutation();
  const deleteUlp = trpc.unit.deleteUlp.useMutation();
  const mutation = row.kind === "UP3" ? deleteUp3 : deleteUlp;

  const usage = describeUnitUsage(unitUsageParts(row));

  if (usage) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[#1e293b]">
          {row.name} masih dipakai oleh {usage}, jadi tidak bisa dihapus.{" "}
          {row.kind === "UP3"
            ? "Pindahkan atau hapus ULP di bawahnya dan lepaskan pengguna yang tertaut lebih dulu."
            : row.reviewCount > 0
              ? "Ulasan yang sudah tercatat mengikat ULP ini secara permanen, jadi ULP ini tetap disimpan."
              : "Lepaskan pengguna yang tertaut di Manajemen Pengguna, lalu hapus lagi."}
        </p>
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onDone} data-autofocus>
            Tutup
          </Button>
        </div>
      </div>
    );
  }

  const handleDelete = async () => {
    try {
      await mutation.mutateAsync({ id: row.id });
      await utils.unit.list.invalidate();
      toast.success(`${row.name} dihapus.`);
      onDone();
    } catch {
      // The error stays visible in the dialog through mutation.error.
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-[#1e293b]">
        {row.name} ({row.code}) akan dihapus dari master data. Tindakan ini tidak bisa dibatalkan.
      </p>
      {mutation.error && (
        <p role="alert" className="rounded-xl bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">
          {mutation.error.message}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} data-autofocus>
          Batal
        </Button>
        {/* The shared destructive fill (#ef4444) gives white text only 3.76:1; #b91c1c reaches 6.47:1. */}
        <Button
          type="button"
          variant="destructive"
          onClick={handleDelete}
          disabled={mutation.isPending}
          className="bg-[#b91c1c] hover:bg-[#991b1b]"
        >
          {mutation.isPending ? "Menghapus..." : `Hapus ${row.kind}`}
        </Button>
      </div>
    </div>
  );
}
