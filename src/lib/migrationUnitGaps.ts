import { normalizeUnitName, ulpLookupKey, up3LookupKey } from "@/lib/unitNames";

/** Shared by the importer's error reason and the queries that pick those rows back out. */
export const UNKNOWN_UNIT_REASON_MARKER = "tidak terdaftar di data master unit";

export type UnitGapStatus = "ULP_MISSING" | "UP3_AND_ULP_MISSING" | "ULP_ADDED_SINCE";

export interface UnitGap {
  /** The names as the file wrote them (first spelling seen), normalized to master-data casing. */
  up3Name: string;
  ulpName: string;
  status: UnitGapStatus;
  /** The master UP3 the file's UP3 resolves to, so the add-ULP form can preselect it. */
  registeredUp3: { id: string; name: string } | null;
  rowCount: number;
  rowRanges: Array<[number, number]>;
  /** Registered ULPs close enough to be the intended one when the file has a typo. */
  similarUlps: Array<{ name: string; up3Name: string }>;
}

export interface UnitGapSummary {
  totalRows: number;
  gaps: UnitGap[];
}

interface ErrorRow {
  rowNumber: number;
  rawRowData: string | null;
}

interface MasterUp3 {
  id: string;
  name: string;
  code: string;
}

interface MasterUlp {
  id: string;
  name: string;
  code: string;
  up3Id: string;
}

export function unknownUnitRawRowData(row: { up3Name: string; ulpName: string; playstoreReviewerName: string }): string {
  return JSON.stringify({
    reviewer: row.playstoreReviewerName,
    unit: `${row.up3Name} / ${row.ulpName}`,
    up3Name: row.up3Name,
    ulpName: row.ulpName,
  });
}

/** Rows logged before up3Name/ulpName were stored only carry the joined "UP3 / ULP" string. */
function readUnitNames(rawRowData: string | null): { up3Name: string; ulpName: string } | null {
  if (!rawRowData) return null;
  try {
    const data = JSON.parse(rawRowData) as Record<string, unknown>;
    if (typeof data.ulpName === "string") {
      return { up3Name: typeof data.up3Name === "string" ? data.up3Name : "", ulpName: data.ulpName };
    }
    if (typeof data.unit === "string") {
      const split = data.unit.indexOf(" / ");
      if (split === -1) return { up3Name: "", ulpName: data.unit };
      return { up3Name: data.unit.slice(0, split), ulpName: data.unit.slice(split + 3) };
    }
  } catch {
    return null;
  }
  return null;
}

export function compressRowNumbers(rowNumbers: readonly number[]): Array<[number, number]> {
  const sorted = [...new Set(rowNumbers)].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];
  for (const n of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else ranges.push([n, n]);
  }
  return ranges;
}

export function formatRowRanges(ranges: ReadonlyArray<readonly [number, number]>, max = 4): string {
  const shown = ranges.slice(0, max).map(([from, to]) => (from === to ? `#${from}` : `#${from}–#${to}`));
  const rest = ranges.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} dan ${rest} rentang lain` : shown.join(", ");
}

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

/** A one- or two-letter slip, or one name inside the other ("LAHAT" in "LAHATKOTA"). */
function similarity(key: string, candidate: string): number | null {
  if (!key || !candidate) return null;
  const distance = editDistance(key, candidate);
  if (distance <= (key.length >= 8 ? 2 : 1)) return distance;
  const shorter = key.length < candidate.length ? key : candidate;
  const longer = shorter === key ? candidate : key;
  if (shorter.length >= 4 && longer.includes(shorter)) return 3;
  return null;
}

export function summarizeUnitGaps(
  rows: readonly ErrorRow[],
  up3s: readonly MasterUp3[],
  ulps: readonly MasterUlp[]
): UnitGapSummary {
  const up3ByKey = new Map<string, MasterUp3>();
  for (const up3 of up3s) {
    up3ByKey.set(up3LookupKey(up3.name), up3);
    up3ByKey.set(up3.code.toUpperCase(), up3);
  }
  const up3NameById = new Map(up3s.map((up3) => [up3.id, up3.name]));
  const ulpKeys = new Set<string>();
  for (const ulp of ulps) {
    ulpKeys.add(ulpLookupKey(ulp.name));
    ulpKeys.add(ulp.code.toUpperCase());
  }

  const groups = new Map<string, { up3Name: string; ulpName: string; rowNumbers: number[] }>();
  for (const row of rows) {
    const names = readUnitNames(row.rawRowData);
    if (!names) continue;
    const key = `${up3LookupKey(names.up3Name)}|${ulpLookupKey(names.ulpName)}`;
    const group = groups.get(key);
    if (group) group.rowNumbers.push(row.rowNumber);
    else
      groups.set(key, {
        up3Name: normalizeUnitName(names.up3Name),
        ulpName: normalizeUnitName(names.ulpName),
        rowNumbers: [row.rowNumber],
      });
  }

  const gaps: UnitGap[] = [...groups.values()].map((group) => {
    const ulpKey = ulpLookupKey(group.ulpName);
    const up3 = up3ByKey.get(up3LookupKey(group.up3Name)) ?? up3ByKey.get(group.up3Name) ?? null;
    const addedSince = ulpKeys.has(ulpKey) || ulpKeys.has(group.ulpName);

    const similarUlps = addedSince
      ? []
      : ulps
          .map((ulp) => ({ ulp, score: similarity(ulpKey, ulpLookupKey(ulp.name)) }))
          .filter((c): c is { ulp: MasterUlp; score: number } => c.score !== null)
          .sort((a, b) => a.score - b.score)
          .slice(0, 3)
          .map(({ ulp }) => ({ name: ulp.name, up3Name: up3NameById.get(ulp.up3Id) ?? "" }));

    return {
      up3Name: group.up3Name,
      ulpName: group.ulpName,
      status: addedSince ? "ULP_ADDED_SINCE" : up3 ? "ULP_MISSING" : "UP3_AND_ULP_MISSING",
      registeredUp3: up3 ? { id: up3.id, name: up3.name } : null,
      rowCount: group.rowNumbers.length,
      rowRanges: compressRowNumbers(group.rowNumbers),
      similarUlps,
    };
  });

  gaps.sort((a, b) => b.rowCount - a.rowCount || a.rowRanges[0][0] - b.rowRanges[0][0]);
  return { totalRows: gaps.reduce((sum, gap) => sum + gap.rowCount, 0), gaps };
}
