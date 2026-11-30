/**
 * Explains a Target Kumulatif as "n hari × target" parts, from the same Kalender Target days
 * the report sums. Pure, so the page and its tests read the calendar the same way.
 */

export type TargetSource = "weekday" | "weekend" | "calendar";

export interface TargetPart {
  source: TargetSource;
  dailyTarget: number;
  days: number;
}

export interface TargetBreakdown {
  parts: TargetPart[];
  total: number;
}

const SOURCE_ORDER: TargetSource[] = ["weekday", "weekend", "calendar"];

const SOURCE_LABEL: Record<TargetSource, string> = {
  weekday: "Senin s.d. Jumat",
  weekend: "Sabtu/Minggu",
  calendar: "Kalender Target",
};

function sourceOf(day: { date: string; isDefault: boolean }): TargetSource {
  if (!day.isDefault) return "calendar";
  const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6 ? "weekend" : "weekday";
}

export function targetBreakdown(
  days: ReadonlyArray<{ date: string; dailyTarget: number; isDefault: boolean }>
): TargetBreakdown {
  const parts = new Map<string, TargetPart>();
  for (const day of days) {
    const source = sourceOf(day);
    const key = `${source}:${day.dailyTarget}`;
    const part = parts.get(key) ?? { source, dailyTarget: day.dailyTarget, days: 0 };
    part.days += 1;
    parts.set(key, part);
  }
  const sorted = [...parts.values()].sort(
    (a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || b.dailyTarget - a.dailyTarget
  );
  return { parts: sorted, total: days.reduce((sum, d) => sum + d.dailyTarget, 0) };
}

export function targetSourceLabel(source: TargetSource): string {
  return SOURCE_LABEL[source];
}

/** "21 hari × 50 (Senin s.d. Jumat) + 9 hari × 20 (Sabtu/Minggu) = 1.230" */
export function describeTargetBreakdown(breakdown: TargetBreakdown): string {
  const terms = breakdown.parts.map(
    (p) => `${p.days} hari × ${p.dailyTarget.toLocaleString("id-ID")} (${SOURCE_LABEL[p.source]})`
  );
  return `${terms.join(" + ")} = ${breakdown.total.toLocaleString("id-ID")}`;
}
