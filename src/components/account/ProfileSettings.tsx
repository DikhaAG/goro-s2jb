"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { roleLabel } from "@/lib/roleLabels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MIN_PASSWORD_LENGTH = 6;

const labelClass = "block text-xs font-semibold text-[#334155] mb-1.5";
const cardClass = "bg-white rounded-2xl border border-[#e2e8f0] p-5 sm:p-6";

type Feedback = { kind: "success" | "error"; message: string } | null;

function FeedbackLine({ feedback }: { feedback: Feedback }) {
  return (
    <div role="status" aria-live="polite" className="min-h-[1.25rem]">
      {feedback && (
        <p
          className={
            feedback.kind === "success"
              ? "flex items-center gap-1.5 text-xs font-semibold text-[#15803d]"
              : "flex items-center gap-1.5 text-xs font-semibold text-[#b91c1c]"
          }
        >
          {feedback.kind === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </p>
      )}
    </div>
  );
}

function formatJoinDate(value: Date | string) {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function DisplayNameForm({ savedName }: { savedName: string }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(savedName);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const mutation = trpc.auth.updateProfile.useMutation({
    onSuccess: async (result) => {
      setName(result.name);
      setFeedback({ kind: "success", message: "Nama tersimpan." });
      // The sidebar reads the name from getSession, so both queries refresh.
      await Promise.all([utils.auth.profile.invalidate(), utils.auth.getSession.invalidate()]);
    },
    onError: (error) => {
      setFeedback({ kind: "error", message: error.message || "Nama gagal disimpan." });
    },
  });

  const trimmed = name.trim();
  const unchanged = trimmed === savedName;

  const handleSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed.length < 2) {
      setFeedback({ kind: "error", message: "Nama minimal 2 karakter." });
      return;
    }
    setFeedback(null);
    mutation.mutate({ name: trimmed });
  };

  return (
    <section aria-labelledby="profile-name-heading" className={cardClass}>
      <h2 id="profile-name-heading" className="text-base font-semibold text-[#0f172a]">
        Nama tampilan
      </h2>
      <p className="text-sm text-[#64748b] mt-1">
        Nama ini tampil di sidebar dan di daftar pengguna yang dikelola Super Admin.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3" noValidate>
        <div>
          <label htmlFor="profile-name" className={labelClass}>
            Nama lengkap
          </label>
          <Input
            id="profile-name"
            name="name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setFeedback(null);
            }}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <FeedbackLine feedback={feedback} />
          <Button type="submit" disabled={unchanged || mutation.isPending} className="sm:w-auto w-full">
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Simpan Nama
          </Button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);

  const mutation = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        kind: "success",
        message: "Kata sandi diganti. Sesi di perangkat lain sudah diakhiri.",
      });
    },
    onError: (error) => {
      setFeedback({ kind: "error", message: error.message || "Kata sandi gagal diganti." });
    },
  });

  const clearFeedback = () => setFeedback(null);

  const handleSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentPassword) {
      setFeedback({ kind: "error", message: "Isi kata sandi saat ini." });
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setFeedback({
        kind: "error",
        message: `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`,
      });
      return;
    }
    if (newPassword === currentPassword) {
      setFeedback({ kind: "error", message: "Kata sandi baru harus berbeda dari yang lama." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ kind: "error", message: "Konfirmasi kata sandi tidak sama." });
      return;
    }
    setFeedback(null);
    mutation.mutate({ currentPassword, newPassword });
  };

  return (
    <section aria-labelledby="profile-password-heading" className={cardClass}>
      <h2 id="profile-password-heading" className="text-base font-semibold text-[#0f172a]">
        Kata sandi
      </h2>
      <p className="text-sm text-[#64748b] mt-1">
        Setelah diganti, sesi Anda di perangkat lain berakhir. Perangkat ini tetap masuk.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="profile-current-password" className={labelClass}>
            Kata sandi saat ini
          </label>
          <Input
            id="profile-current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
              clearFeedback();
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-new-password" className={labelClass}>
              Kata sandi baru
            </label>
            <Input
              id="profile-new-password"
              type="password"
              autoComplete="new-password"
              aria-describedby="profile-new-password-hint"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                clearFeedback();
              }}
            />
            <p id="profile-new-password-hint" className="text-xs text-[#64748b] mt-1.5">
              Minimal {MIN_PASSWORD_LENGTH} karakter.
            </p>
          </div>
          <div>
            <label htmlFor="profile-confirm-password" className={labelClass}>
              Ulangi kata sandi baru
            </label>
            <Input
              id="profile-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                clearFeedback();
              }}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <FeedbackLine feedback={feedback} />
          <Button type="submit" disabled={mutation.isPending} className="sm:w-auto w-full">
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Ganti Kata Sandi
          </Button>
        </div>
      </form>
    </section>
  );
}

export function ProfileSettings() {
  const profileQuery = trpc.auth.profile.useQuery();
  const profile = profileQuery.data;

  if (profileQuery.isLoading) {
    return (
      <div className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className={`${cardClass} flex items-center gap-3 text-sm text-[#64748b]`}>
          <Loader2 className="w-4 h-4 animate-spin text-[#00a2b9]" />
          <span>Memuat data akun Anda...</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className={`${cardClass} space-y-4`}>
          <p className="flex items-start gap-2 text-sm text-[#b91c1c] font-semibold">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              Data akun tidak dapat dimuat.
              {profileQuery.error?.message ? ` ${profileQuery.error.message}` : ""}
            </span>
          </p>
          <Button variant="outline" onClick={() => profileQuery.refetch()}>
            <RefreshCw className="w-4 h-4 mr-2 text-[#64748b]" />
            Coba Lagi
          </Button>
        </div>
      </div>
    );
  }

  const unitLine = [profile.up3?.name, profile.ulp?.name].filter(Boolean).join(" • ");

  return (
    <div className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <section aria-labelledby="profile-heading" className={cardClass}>
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-full bg-[#e7eeff] text-[#006877] text-xl font-bold flex items-center justify-center shrink-0 border border-[#cfdaf2]"
          >
            {profile.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1
              id="profile-heading"
              className="text-xl sm:text-2xl font-semibold text-[#0f172a] tracking-tight truncate"
            >
              {profile.name}
            </h1>
            <p className="text-sm text-[#64748b] truncate">
              {profile.username} • {roleLabel(profile.role)}
            </p>
          </div>
        </div>

        <dl className="mt-6 pt-5 border-t border-[#f1f5f9] grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-[#64748b]">Username</dt>
            <dd className="font-semibold text-[#1e293b] mt-0.5 break-all">{profile.username}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-[#64748b]">Unit penugasan</dt>
            <dd className="font-semibold text-[#1e293b] mt-0.5">
              {unitLine || "Tidak terikat unit"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-[#64748b]">Terdaftar sejak</dt>
            <dd className="font-semibold text-[#1e293b] mt-0.5">
              {formatJoinDate(profile.createdAt)}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-[#64748b] mt-4">
          Username, peran, dan unit penugasan diatur oleh Super Admin. Hubungi Super Admin bila
          salah satunya perlu diubah.
        </p>
      </section>

      <DisplayNameForm savedName={profile.name} />
      <PasswordForm />
    </div>
  );
}
