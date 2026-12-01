import React from "react";
import { ModuleLoadingSkeleton } from "@/components/layout/ModuleLoadingSkeleton";

export default function AccountLoading() {
  return <ModuleLoadingSkeleton label="Memuat profil akun Anda..." variant="form" />;
}
