import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { Role } from "@prisma/client";
import { createMigrationBatch } from "@/server/services/migrationBatch";
import { migrationRouter } from "@/server/routers/migration";
import prisma from "@/lib/prisma";

type Batch = { id: string; status: string; filePath: string | null };

function matchesWhere(batch: Batch, where: any = {}) {
  if (where.id?.in && !where.id.in.includes(batch.id)) return false;
  if (where.status?.in && !where.status.in.includes(batch.status)) return false;
  if (where.filePath?.not === null && batch.filePath === null) return false;
  return true;
}

function createPurgeDb(seed: { batches: Batch[]; errors?: { batchId: string }[]; reviews?: { migrationBatchId: string | null }[] }) {
  const batches = [...seed.batches];
  const errors = [...(seed.errors ?? [])];
  const reviews = [...(seed.reviews ?? [])];

  const db: any = {
    batches,
    errors,
    reviews,
    migrationBatch: {
      count: vi.fn(async ({ where = {} }: any = {}) => batches.filter((b) => matchesWhere(b, where)).length),
      findMany: vi.fn(async ({ where = {} }: any = {}) =>
        batches.filter((b) => matchesWhere(b, where)).map((b) => ({ id: b.id, filePath: b.filePath }))
      ),
      deleteMany: vi.fn(async ({ where = {} }: any = {}) => {
        const doomed = batches.filter((b) => matchesWhere(b, where));
        for (const b of doomed) {
          batches.splice(batches.indexOf(b), 1);
          for (let i = errors.length - 1; i >= 0; i--) if (errors[i].batchId === b.id) errors.splice(i, 1);
          for (const r of reviews) if (r.migrationBatchId === b.id) r.migrationBatchId = null;
        }
        return { count: doomed.length };
      }),
    },
    migrationErrorLog: {
      count: vi.fn(async ({ where = {} }: any = {}) =>
        errors.filter((e) => !where.batchId?.in || where.batchId.in.includes(e.batchId)).length
      ),
    },
    ratingReview: {
      count: vi.fn(async ({ where = {} }: any = {}) =>
        reviews.filter((r) => {
          if (where.migrationBatchId?.in) return where.migrationBatchId.in.includes(r.migrationBatchId);
          if (where.migrationBatchId?.not === null) return r.migrationBatchId !== null;
          return true;
        }).length
      ),
    },
    $transaction: vi.fn(async (fn: (tx: any) => Promise<unknown>) => fn(db)),
  };
  return db;
}

const superAdmin = { id: "admin-1", name: "Root", role: Role.SUPER_ADMIN };
const pegawai = { id: "pegawai-1", name: "Budi", role: Role.PEGAWAI };

describe("Hapus riwayat Batch Migrasi (Super Admin)", () => {
  let uploadDir: string;
  let audit: ReturnType<typeof vi.fn>;
  let redis: { get: any; set: any };

  const writeSource = async (name: string) => {
    const file = path.join(uploadDir, "migration", name);
    await fs.promises.writeFile(file, "a,b\n");
    return file;
  };

  beforeEach(async () => {
    uploadDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "goro-purge-"));
    await fs.promises.mkdir(path.join(uploadDir, "migration"));
    audit = vi.fn(async () => null);
    redis = { get: vi.fn(async () => null), set: vi.fn(async () => "OK") };
  });

  afterEach(async () => {
    await fs.promises.rm(uploadDir, { recursive: true, force: true });
  });

  it("summarises what a purge would touch", async () => {
    const db = createPurgeDb({
      batches: [
        { id: "b1", status: "COMPLETED", filePath: "/x/b1.csv" },
        { id: "b2", status: "PAUSED", filePath: null },
      ],
      errors: [{ batchId: "b1" }, { batchId: "b1" }, { batchId: "b2" }],
      reviews: [{ migrationBatchId: "b1" }, { migrationBatchId: null }],
    });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    await expect(service.purgeSummary(superAdmin)).resolves.toEqual({
      batchCount: 2,
      activeBatchCount: 1,
      errorLogCount: 3,
      linkedReviewCount: 1,
      sourceFileCount: 1,
    });
  });

  it("refuses anyone but Super Admin", async () => {
    const db = createPurgeDb({ batches: [{ id: "b1", status: "COMPLETED", filePath: null }] });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    await expect(service.purgeSummary(pegawai)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.purgeHistory(pegawai)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.migrationBatch.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses while any batch is still pending, processing, or paused", async () => {
    const kept = await writeSource("kept.csv");
    const db = createPurgeDb({
      batches: [
        { id: "b1", status: "COMPLETED", filePath: kept },
        { id: "b2", status: "PROCESSING", filePath: null },
      ],
    });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    await expect(service.purgeHistory(superAdmin)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(db.batches).toHaveLength(2);
    expect(fs.existsSync(kept)).toBe(true);
    expect(audit).not.toHaveBeenCalled();
  });

  it("deletes every batch with its error logs and source files, keeps reviews, and audits the counts", async () => {
    const f1 = await writeSource("one.csv");
    const f2 = await writeSource("two.xlsx");
    const unrelated = await writeSource("not-a-batch.csv");
    const db = createPurgeDb({
      batches: [
        { id: "b1", status: "COMPLETED", filePath: f1 },
        { id: "b2", status: "FAILED", filePath: f2 },
        { id: "b3", status: "CANCELLED", filePath: path.join(uploadDir, "migration", "gone.csv") },
        { id: "b4", status: "COMPLETED", filePath: "/etc/passwd" },
      ],
      errors: [{ batchId: "b1" }, { batchId: "b2" }, { batchId: "b2" }],
      reviews: [{ migrationBatchId: "b1" }, { migrationBatchId: "b1" }, { migrationBatchId: null }],
    });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    const result = await service.purgeHistory(superAdmin);

    expect(result).toEqual({
      deletedBatches: 4,
      deletedErrorLogs: 3,
      unlinkedReviews: 2,
      filesDeleted: 2,
      filesMissing: 1,
      filesFailed: 1,
    });
    expect(db.batches).toHaveLength(0);
    expect(db.errors).toHaveLength(0);
    expect(db.reviews).toHaveLength(3);
    expect(fs.existsSync(f1)).toBe(false);
    expect(fs.existsSync(f2)).toBe(false);
    expect(fs.existsSync(unrelated)).toBe(true);
    expect(fs.existsSync("/etc/passwd")).toBe(true);
    expect(audit).toHaveBeenCalledWith({
      userId: superAdmin.id,
      action: "PURGE_MIGRATION_HISTORY",
      entityType: "MigrationBatch",
      entityId: null,
      metadata: result,
    });
    expect(redis.set).toHaveBeenCalledWith("reports:last_update_timestamp", expect.any(String));
  });

  it("rolls back when a batch changes status between the check and the delete", async () => {
    const f1 = await writeSource("one.csv");
    const db = createPurgeDb({
      batches: [
        { id: "b1", status: "COMPLETED", filePath: f1 },
        { id: "b2", status: "FAILED", filePath: null },
      ],
    });
    // A resume lands after the snapshot: b2 is no longer terminal when deleteMany runs.
    const realDelete = db.migrationBatch.deleteMany.getMockImplementation();
    db.migrationBatch.deleteMany.mockImplementationOnce(async (args: any) => {
      db.batches[1].status = "PROCESSING";
      return realDelete(args);
    });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    await expect(service.purgeHistory(superAdmin)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(fs.existsSync(f1)).toBe(true);
    expect(audit).not.toHaveBeenCalled();
  });

  it("returns zero counts without auditing when there is nothing to delete", async () => {
    const db = createPurgeDb({ batches: [] });
    const service = createMigrationBatch({ prisma: db, baseUploadDir: uploadDir, audit, redis });

    await expect(service.purgeHistory(superAdmin)).resolves.toMatchObject({ deletedBatches: 0 });
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("migration.purgeHistory router", () => {
  beforeEach(() => vi.restoreAllMocks());

  const callerFor = (role: Role) =>
    migrationRouter.createCaller({
      prisma,
      user: { id: `${role}-id`, name: role, username: role, email: null, role, up3Id: null, ulpId: null },
      req: {} as any,
      res: {} as any,
    } as any);

  it("rejects Pegawai before touching the database", async () => {
    const spy = vi.spyOn(prisma, "$transaction");
    await expect(callerFor(Role.PEGAWAI).purgeHistory({ confirmation: "HAPUS" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(callerFor(Role.PEGAWAI).getPurgeSummary()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("requires the typed confirmation word", async () => {
    const spy = vi.spyOn(prisma, "$transaction");
    await expect(
      callerFor(Role.SUPER_ADMIN).purgeHistory({ confirmation: "hapus" } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(spy).not.toHaveBeenCalled();
  });
});
