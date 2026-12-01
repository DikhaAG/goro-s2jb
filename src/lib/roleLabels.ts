import type { Role } from "@prisma/client";

const ROLE_LABELS: Readonly<Record<Role, string>> = Object.freeze({
  PETUGAS_LAPANGAN: "Petugas Lapangan",
  PEGAWAI: "Operator Triase",
  MANAGER: "Manager UID",
  SUPER_ADMIN: "Super Admin",
});

/** How a role is named in the interface; signed-out visitors read as "Tamu Operasional". */
export function roleLabel(role: Role | string | null | undefined): string {
  return (role && ROLE_LABELS[role as Role]) || "Tamu Operasional";
}
