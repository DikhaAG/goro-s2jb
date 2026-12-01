"use client";

import { UserCog } from "lucide-react";
import { ModuleErrorFallback } from "@/components/layout/ModuleErrorFallback";

export default function AccountError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ModuleErrorFallback
      error={error}
      reset={reset}
      moduleName="Account Module"
      badgeLabel="KESALAHAN HALAMAN PROFIL"
      defaultTitle="Gagal Memuat Profil"
      defaultMessage="Data akun Anda tidak dapat diambil dari server. Coba muat ulang halaman."
      retryLabel="Muat Ulang Profil"
      icon={UserCog}
      themeColor="slate"
    />
  );
}
