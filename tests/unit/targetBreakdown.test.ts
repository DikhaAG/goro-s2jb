import { describe, expect, it } from "vitest";
import { describeTargetBreakdown, targetBreakdown } from "@/lib/targetBreakdown";

// November 2026: the 1st is a Sunday, so 1-30 has 21 weekdays and 9 weekend days.
function november(upToDay: number, overrides: Record<string, number> = {}) {
  return Array.from({ length: upToDay }, (_, i) => {
    const date = `2026-11-${String(i + 1).padStart(2, "0")}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const isWeekend = weekday === 0 || weekday === 6;
    return date in overrides
      ? { date, dailyTarget: overrides[date], isDefault: false }
      : { date, dailyTarget: isWeekend ? 20 : 50, isDefault: true };
  });
}

describe("targetBreakdown", () => {
  it("splits a month of default targets into weekdays at 50 and weekend days at 20", () => {
    const result = targetBreakdown(november(30));
    expect(result.total).toBe(21 * 50 + 9 * 20);
    expect(result.parts).toEqual([
      { source: "weekday", dailyTarget: 50, days: 21 },
      { source: "weekend", dailyTarget: 20, days: 9 },
    ]);
    expect(describeTargetBreakdown(result)).toBe(
      "21 hari × 50 (Senin s.d. Jumat) + 9 hari × 20 (Sabtu/Minggu) = 1.230"
    );
  });

  it("lists Kalender Target dates separately, grouped by value", () => {
    const result = targetBreakdown(
      november(7, { "2026-11-02": 70, "2026-11-03": 70, "2026-11-04": 0 })
    );
    // 1 Sun (20), 2-3 calendar 70, 4 calendar 0, 5-6 Thu-Fri (50), 7 Sat (20)
    expect(result.total).toBe(20 + 140 + 0 + 100 + 20);
    expect(describeTargetBreakdown(result)).toBe(
      "2 hari × 50 (Senin s.d. Jumat) + 2 hari × 20 (Sabtu/Minggu) + 2 hari × 70 (Kalender Target) + 1 hari × 0 (Kalender Target) = 280"
    );
  });

  it("describes a single day", () => {
    expect(describeTargetBreakdown(targetBreakdown(november(1)))).toBe("1 hari × 20 (Sabtu/Minggu) = 20");
  });
});
