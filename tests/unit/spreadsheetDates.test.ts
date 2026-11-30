import { afterEach, describe, expect, it } from "vitest";
import { normalizeSpreadsheetRow, parseSpreadsheetDate } from "@/server/services/migrationBatch/spreadsheet";
import { wibDateOf } from "@/lib/wibDate";

const ORIGINAL_TZ = process.env.TZ;

function row(timestamp: unknown, entryDate: unknown): unknown[] {
  return [timestamp, "UP3 PALEMBANG", "ULP RIVAI", "Rudi", entryDate, "", "V5.2.79", "", "", "", "TIDAK", "TRUE", ""];
}

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

describe("parseSpreadsheetDate", () => {
  it("reads DD/MM/YYYY dates as WIB calendar days", () => {
    const d = parseSpreadsheetDate("02/07/2026");
    expect(d?.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(wibDateOf(d!)).toBe("2026-07-02");
  });

  it("reads DD/MM/YYYY timestamps day-first, like the Form Responses export", () => {
    expect(parseSpreadsheetDate("02/07/2026 11:02:22")?.toISOString()).toBe("2026-07-02T04:02:22.000Z");
    expect(wibDateOf(parseSpreadsheetDate("13/07/2026 11:39:02")!)).toBe("2026-07-13");
    expect(wibDateOf(parseSpreadsheetDate("04/07/2026 4:23:45")!)).toBe("2026-07-04");
  });

  it("keeps an evening WIB timestamp on its own day", () => {
    expect(wibDateOf(parseSpreadsheetDate("02/07/2026 20:15:00")!)).toBe("2026-07-02");
    expect(wibDateOf(parseSpreadsheetDate("31/12/2025 23:59:59")!)).toBe("2025-12-31");
  });

  it("gives the same instant whatever the server timezone is", () => {
    process.env.TZ = "UTC";
    const inUtc = parseSpreadsheetDate("02/07/2026 20:15:00")?.toISOString();
    process.env.TZ = "Asia/Jakarta";
    const inWib = parseSpreadsheetDate("02/07/2026 20:15:00")?.toISOString();
    process.env.TZ = "America/New_York";
    const inNy = parseSpreadsheetDate("02/07/2026 20:15:00")?.toISOString();
    expect(inUtc).toBe("2026-07-02T13:15:00.000Z");
    expect(inWib).toBe(inUtc);
    expect(inNy).toBe(inUtc);
  });

  it("reads Excel serials and ExcelJS dates as WIB wall-clock values", () => {
    // 46205 is 2026-07-02; .85 of a day is 20:24.
    expect(wibDateOf(parseSpreadsheetDate(46205)!)).toBe("2026-07-02");
    expect(wibDateOf(parseSpreadsheetDate(46205.85)!)).toBe("2026-07-02");
    // ExcelJS hands back the cell's wall-clock time encoded as UTC.
    expect(parseSpreadsheetDate(new Date(Date.UTC(2026, 6, 2, 20, 15)))?.toISOString()).toBe(
      "2026-07-02T13:15:00.000Z"
    );
    expect(parseSpreadsheetDate({ result: 46205 })?.toISOString()).toBe("2026-07-01T17:00:00.000Z");
  });

  it("reads ISO dates as WIB days and keeps explicit offsets exact", () => {
    expect(parseSpreadsheetDate("2026-07-02")?.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(parseSpreadsheetDate("2026-07-02 08:30")?.toISOString()).toBe("2026-07-02T01:30:00.000Z");
    expect(parseSpreadsheetDate("2026-07-01T17:00:00.000Z")?.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(parseSpreadsheetDate("2026-07-02T08:00:00+07:00")?.toISOString()).toBe("2026-07-02T01:00:00.000Z");
  });

  it("returns null for empty, unreadable, or impossible dates", () => {
    expect(parseSpreadsheetDate("")).toBeNull();
    expect(parseSpreadsheetDate(null)).toBeNull();
    expect(parseSpreadsheetDate("bukan tanggal")).toBeNull();
    expect(parseSpreadsheetDate("31/02/2026")).toBeNull();
    expect(parseSpreadsheetDate("02/13/2026")).toBeNull();
  });
});

describe("normalizeSpreadsheetRow entry date rules", () => {
  // 30 Nov 2026, 12:00 WIB
  const now = new Date("2026-11-30T05:00:00.000Z");

  it("accepts an entry date of today", () => {
    const result = normalizeSpreadsheetRow(2, row("30/11/2026 09:00:00", "30/11/2026"), now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(wibDateOf(result.row.entryDate)).toBe("2026-11-30");
  });

  it("rejects an entry date after today", () => {
    const result = normalizeSpreadsheetRow(2, row("30/11/2026 09:00:00", "01/12/2026"), now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toMatch(/melebihi waktu sekarang/);
  });

  it("rejects a timestamp fallback that is later than now", () => {
    const result = normalizeSpreadsheetRow(2, row("30/11/2026 13:00:00", ""), now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toMatch(/melebihi waktu sekarang/);
  });

  it("falls back to the timestamp when Tanggal Masuk is empty", () => {
    const result = normalizeSpreadsheetRow(2, row("02/07/2026 20:15:00", ""), now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(wibDateOf(result.row.entryDate)).toBe("2026-07-02");
  });

  it("rejects a row without any readable date instead of filing it under today", () => {
    const result = normalizeSpreadsheetRow(2, row("", "bukan tanggal"), now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toMatch(/Tanggal entri kosong atau tidak valid/);
  });

  it("uses the entry date as the timestamp when the timestamp is unreadable", () => {
    const result = normalizeSpreadsheetRow(2, row("rusak", "15/08/2025"), now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.row.timestamp.toISOString()).toBe(result.row.entryDate.toISOString());
  });
});
