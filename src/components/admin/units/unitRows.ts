import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers/_app";
import type { UnitLevel } from "@/lib/validators/unit";

export type UnitList = inferRouterOutputs<AppRouter>["unit"]["list"];
export type Up3Item = UnitList["up3s"][number];

/** One table row for either level; a UP3 row carries its ULP as subRows for TanStack's expanding model. */
export interface UnitRow {
  kind: UnitLevel;
  id: string;
  code: string;
  name: string;
  up3Id: string | null;
  parentName: string | null;
  ulpCount: number | null;
  userCount: number;
  reviewCount: number;
  /** A ULP also matches its UP3's code and name, so searching "PALEMBANG" keeps every ULP under it. */
  searchText: string;
  subRows?: UnitRow[];
}

export function toUnitRows(up3s: readonly Up3Item[]): UnitRow[] {
  return up3s.map((up3) => ({
    kind: "UP3",
    id: up3.id,
    code: up3.code,
    name: up3.name,
    up3Id: null,
    parentName: null,
    ulpCount: up3.ulps.length,
    userCount: up3.userCount,
    reviewCount: up3.reviewCount,
    searchText: `${up3.code} ${up3.name}`.toUpperCase(),
    subRows: up3.ulps.map((ulp) => ({
      kind: "ULP",
      id: ulp.id,
      code: ulp.code,
      name: ulp.name,
      up3Id: ulp.up3Id,
      parentName: up3.name,
      ulpCount: null,
      userCount: ulp.userCount,
      reviewCount: ulp.reviewCount,
      searchText: `${ulp.code} ${ulp.name} ${up3.code} ${up3.name}`.toUpperCase(),
    })),
  }));
}

/** What still points at a unit; deleting is refused while this is non-empty. */
export function unitUsageParts(row: UnitRow): Array<readonly [number, string]> {
  return [
    [row.ulpCount ?? 0, "ULP"],
    [row.userCount, "pengguna"],
    [row.reviewCount, "ulasan"],
  ];
}

export type UnitDialog =
  /** thenUlpName: open the add-ULP form under the new UP3 once it is saved. */
  | { type: "up3"; row?: UnitRow; defaultName?: string; thenUlpName?: string }
  | { type: "ulp"; row?: UnitRow; up3Id?: string; defaultName?: string }
  | { type: "delete"; row: UnitRow };

/** What /units?tambah=... asks for; the migration page links here for units its import skipped. */
export interface UnitAddIntent {
  type: "up3" | "ulp";
  up3Id?: string;
  name?: string;
  ulpName?: string;
}

export function readUnitAddIntent(params: Record<string, string | string[] | undefined>): UnitAddIntent | null {
  const one = (key: string) => {
    const value = params[key];
    const text = (Array.isArray(value) ? value[0] : value)?.trim();
    return text ? text : undefined;
  };
  const type = one("tambah");
  if (type !== "up3" && type !== "ulp") return null;
  return { type, up3Id: one("up3"), name: one("nama"), ulpName: one("ulp") };
}
