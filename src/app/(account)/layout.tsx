import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { requireServerAuth } from "@/lib/server-auth";

/** Pages about the signed-in user's own account; every operational role may open them. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requireServerAuth();
  return <AppShell pageTitle="Profil Saya">{children}</AppShell>;
}
