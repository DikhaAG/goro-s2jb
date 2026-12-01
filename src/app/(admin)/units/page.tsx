import type { Metadata } from "next";
import { UnitManagement } from "@/components/admin/units/UnitManagement";

export const metadata: Metadata = {
  title: "Manajemen Unit | GORO S2JB 2026",
  description: "Kelola master data UP3 dan ULP di bawah UID S2JB",
};

export default function UnitsPage() {
  return <UnitManagement />;
}
