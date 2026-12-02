import type { Metadata } from "next";
import { UnitManagement } from "@/components/admin/units/UnitManagement";
import { readUnitAddIntent } from "@/components/admin/units/unitRows";

export const metadata: Metadata = {
  title: "Manajemen Unit | GORO S2JB 2026",
  description: "Kelola master data UP3 dan ULP di bawah UID S2JB",
};

export default async function UnitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <UnitManagement addIntent={readUnitAddIntent(await searchParams)} />;
}
