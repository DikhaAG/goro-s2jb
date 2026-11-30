import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import prisma from "@/lib/prisma";
import { createMigrationBatch } from "@/server/services/migrationBatch";
import { createAchievementReport } from "@/server/services/achievementReport";

// A test-only UP3 with two ULPs, so the report can be filtered to exactly these rows.
const UP3_CODE = "UP3_ZZ_E2E";
const ULP1 = { code: "ULP_ZZ_E2E1", name: "ULP UJI SATU" };
const ULP2 = { code: "ULP_ZZ_E2E2", name: "ULP UJI DUA" };

// Weekdays: 2001-12-31 Mon, 2002-01-05 Sat, 2002-01-07 Mon, 2002-02-01 Fri.
const CSV = [
  "Column 1,Column 2,Column 3,Column 4,Column 5,Column 6,Column 7,Column 8,Column 9,Column 10,Column 11,Column 12,Column 13",
  // December 2001: the previous year must not leak into January.
  "31/12/2001 09:00:00,UP3 UJI,ULP UJI SATU,Des A,31/12/2001,,V5.2.79,,,,TIDAK,TRUE,",
  "31/12/2001 21:00:00,UP3 UJI,ULP UJI SATU,Des B,31/12/2001,,V5.2.79,,,,TIDAK,TRUE,",
  // A Saturday.
  "05/01/2002 10:00:00,UP3 UJI,ULP UJI SATU,Sabtu A,05/01/2002,,V5.2.79,,,,TIDAK,TRUE,",
  // Monday 7 January: two dated rows, one late-evening row dated only by its timestamp, one REJECTED.
  "07/01/2002 08:00:00,UP3 UJI,ULP UJI SATU,Senin A,07/01/2002,,V5.2.79,,,,TIDAK,TRUE,",
  "07/01/2002 09:00:00,UP3 UJI,ULP UJI SATU,Senin B,07/01/2002,,V5.2.79,,,,TIDAK,TRUE,",
  "07/01/2002 23:30:00,UP3 UJI,ULP UJI SATU,Senin C,,,V5.2.79,,,,TIDAK,TRUE,",
  "07/01/2002 10:00:00,UP3 UJI,ULP UJI SATU,Senin Ditolak,07/01/2002,,V5.2.79,,,,TIDAK,FALSE,",
  "07/01/2002 11:00:00,UP3 UJI,ULP UJI DUA,Senin D,07/01/2002,,V5.2.79,,,,TIDAK,TRUE,",
  // February 2002.
  "01/02/2002 08:00:00,UP3 UJI,ULP UJI DUA,Feb A,01/02/2002,,V5.2.79,,,,TIDAK,TRUE,",
  "01/02/2002 09:00:00,UP3 UJI,ULP UJI DUA,Feb B,01/02/2002,,V5.2.79,,,,TIDAK,TRUE,",
  // Future entry date: rejected, never counted.
  "01/02/2002 10:00:00,UP3 UJI,ULP UJI DUA,Masa Depan,01/02/2099,,V5.2.79,,,,TIDAK,TRUE,",
].join("\n");

async function removeFixtures() {
  const up3 = await prisma.uP3.findUnique({ where: { code: UP3_CODE } });
  if (!up3) return;
  const ulps = await prisma.uLP.findMany({ where: { up3Id: up3.id }, select: { id: true } });
  await prisma.ratingReview.deleteMany({ where: { ulpId: { in: ulps.map((u) => u.id) } } });
  await prisma.uLP.deleteMany({ where: { up3Id: up3.id } });
  await prisma.uP3.delete({ where: { id: up3.id } });
}

describe("Batch Migrasi to Laporan Capaian, across days, months and years", () => {
  let up3Id = "";
  let batchId = "";
  let tempDir = "";
  let failedRows = 0;
  const report = (posisi: string) =>
    createAchievementReport({ db: prisma, now: () => new Date("2026-11-30T05:00:00Z") }).monthly(
      { date: posisi, year: Number(posisi.slice(0, 4)), month: Number(posisi.slice(5, 7)), day: Number(posisi.slice(8)) },
      { up3Id }
    );
  const daily = (posisi: string) =>
    createAchievementReport({ db: prisma, now: () => new Date("2026-11-30T05:00:00Z") }).daily(
      { date: posisi, year: Number(posisi.slice(0, 4)), month: Number(posisi.slice(5, 7)), day: Number(posisi.slice(8)) },
      { up3Id }
    );
  const ulpRow = (r: Awaited<ReturnType<typeof report>>, code: string) =>
    r.groups.flatMap((g) => g.ulps).find((u) => u.ulpCode === code)!;

  beforeAll(async () => {
    await removeFixtures();
    const up3 = await prisma.uP3.create({ data: { code: UP3_CODE, name: "UP3 UJI" } });
    up3Id = up3.id;
    await prisma.uLP.createMany({ data: [ULP1, ULP2].map((u) => ({ ...u, up3Id })) });

    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "goro-e2e-"));
    await fs.promises.mkdir(path.join(tempDir, "migration"));
    const csvPath = path.join(tempDir, "migration", "lintas_waktu.csv");
    await fs.promises.writeFile(csvPath, CSV);

    const batch = await prisma.migrationBatch.create({
      data: { fileName: "lintas_waktu.csv", fileSize: CSV.length, filePath: csvPath, targetType: "FORM_RESPONSES_RAW" },
    });
    batchId = batch.id;

    const store = new Map<string, string>();
    const module = createMigrationBatch({
      prisma,
      redis: {
        get: async (k: string) => store.get(k) ?? null,
        set: async (k: string, v: string) => store.set(k, v),
        del: async (k: string) => store.delete(k),
      } as never,
      baseUploadDir: tempDir,
      importQueue: { add: vi.fn() } as never,
      enqueueVerification: vi.fn().mockResolvedValue({ enqueuedCount: 0 }),
      recordTelemetry: vi.fn().mockResolvedValue(undefined),
      audit: vi.fn().mockResolvedValue({}),
    });
    const result = await module.ingest({ importBatchId: batchId, filePath: csvPath });
    expect(result.success).toBe(true);
    failedRows = result.failedRows ?? 0;
  });

  afterAll(async () => {
    await removeFixtures();
    await prisma.migrationErrorLog.deleteMany({ where: { batchId } });
    await prisma.migrationBatch.deleteMany({ where: { id: batchId } });
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  });

  it("stores every valid row and logs the future-dated one", async () => {
    expect(await prisma.ratingReview.count({ where: { migrationBatchId: batchId } })).toBe(10);
    expect(failedRows).toBe(1);
    const errors = await prisma.migrationErrorLog.findMany({ where: { batchId } });
    expect(errors.map((e) => e.errorReason).join()).toMatch(/2099-02-01 melebihi waktu sekarang/);
  });

  it("Laporan Harian on a weekday counts only that WIB day, against a target of 50", async () => {
    const r = await daily("2002-01-07");
    const satu = r.groups[0].ulps.find((u) => u.ulpCode === ULP1.code)!;
    const dua = r.groups[0].ulps.find((u) => u.ulpCode === ULP2.code)!;
    // Senin A, B and the 23:30 row; the REJECTED row is not Realisasi.
    expect(satu).toMatchObject({ dailyTarget: 50, dailyRealization: 3, dailyPercentage: 6 });
    expect(dua).toMatchObject({ dailyTarget: 50, dailyRealization: 1, dailyPercentage: 2 });
    expect(r.groups[0].subtotal).toMatchObject({ dailyTarget: 100, dailyRealization: 4 });
    expect(r.targetIsDefault).toBe(true);
  });

  it("Laporan Harian on a Saturday uses the weekend target of 20", async () => {
    const r = await daily("2002-01-05");
    expect(r.groups[0].ulps.find((u) => u.ulpCode === ULP1.code)).toMatchObject({
      dailyTarget: 20,
      dailyRealization: 1,
      dailyPercentage: 5,
    });
  });

  it("Laporan Bulanan sums 50s and 20s from the 1st and ignores December of the previous year", async () => {
    // 1-7 Jan 2002: Tue-Fri 4x50, Sat-Sun 2x20, Mon 50 = 290.
    const r = await report("2002-01-07");
    expect(ulpRow(r, ULP1.code)).toMatchObject({
      dailyTarget: 50,
      cumulativeTarget: 290,
      cumulativeRealization: 4,
      cumulativePercentage: 1.4,
      status: "TIDAK TERCAPAI",
    });
    expect(ulpRow(r, ULP2.code)).toMatchObject({ cumulativeTarget: 290, cumulativeRealization: 1 });
    expect(r.defaultTargetDates).toHaveLength(7);
  });

  it("Laporan Bulanan for December 2001 counts its own rows against 21 weekdays and 10 weekend days", async () => {
    const r = await report("2001-12-31");
    expect(ulpRow(r, ULP1.code)).toMatchObject({ cumulativeTarget: 21 * 50 + 10 * 20, cumulativeRealization: 2 });
    expect(ulpRow(r, ULP2.code).cumulativeRealization).toBe(0);
  });

  it("restarts the cumulative each month: 31 January excludes February, 1 February excludes January", async () => {
    expect(ulpRow(await report("2002-01-31"), ULP2.code).cumulativeRealization).toBe(1);
    const feb = await report("2002-02-01");
    expect(ulpRow(feb, ULP2.code)).toMatchObject({ cumulativeTarget: 50, cumulativeRealization: 2, cumulativePercentage: 4 });
    expect(ulpRow(feb, ULP1.code).cumulativeRealization).toBe(0);
  });
});
