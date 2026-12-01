import { describe, it, expect, vi, beforeEach } from "vitest";
import { migrationRouter } from "@/server/routers/migration";
import prisma from "@/lib/prisma";
import { Role } from "@prisma/client";
import { importQueue } from "@/server/queues/importQueue";

describe("Migration Monitor RBAC Isolation & Live Metrics (Task 16 AC-6)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("getMonitorBatches RBAC Isolation", () => {
    it("rejects PEGAWAI, since the monitor is Super Admin only", async () => {
      const findManySpy = vi.spyOn(prisma.migrationBatch, "findMany");

      const caller = migrationRouter.createCaller({
        prisma,
        user: {
          id: "pegawai-user-id",
          name: "Budi Pegawai",
          username: "budi",
          email: "budi@pln.co.id",
          role: Role.PEGAWAI,
          up3Id: null,
          ulpId: null,
        },
        req: {} as any,
        res: {} as any,
      } as any);

      await expect(
        caller.getMonitorBatches({ page: 1, pageSize: 10, status: "ALL" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(findManySpy).not.toHaveBeenCalled();
    });

    it("should NOT filter by uploadedById when requested by SUPER_ADMIN", async () => {
      const findManySpy = vi.spyOn(prisma.migrationBatch, "findMany").mockResolvedValueOnce([
        {
          id: "batch-1",
          uploadedById: "user-a",
        },
        {
          id: "batch-2",
          uploadedById: "user-b",
        },
      ] as any);

      vi.spyOn(prisma.migrationBatch, "count").mockResolvedValueOnce(2);

      const caller = migrationRouter.createCaller({
        prisma,
        user: {
          id: "super-admin-id",
          name: "Admin Utama",
          username: "superadmin",
          email: "admin@pln.co.id",
          role: Role.SUPER_ADMIN,
          up3Id: null,
          ulpId: null,
        },
        req: {} as any,
        res: {} as any,
      } as any);

      const result = await caller.getMonitorBatches({
        page: 1,
        pageSize: 10,
        status: "ALL",
      });

      expect(result.isSuperAdmin).toBe(true);
      expect(result.batches).toHaveLength(2);

      // Verify that where clause does NOT contain uploadedById
      const whereArg = findManySpy.mock.calls[0][0]?.where;
      expect(whereArg?.uploadedById).toBeUndefined();
    });

    it("should respect specific status filters such as CANCELLED or COMPLETED", async () => {
      const findManySpy = vi.spyOn(prisma.migrationBatch, "findMany").mockResolvedValueOnce([]);
      vi.spyOn(prisma.migrationBatch, "count").mockResolvedValueOnce(0);

      const caller = migrationRouter.createCaller({
        prisma,
        user: {
          id: "admin-id",
          role: Role.SUPER_ADMIN,
        },
        req: {} as any,
        res: {} as any,
      } as any);

      await caller.getMonitorBatches({
        page: 1,
        pageSize: 10,
        status: "CANCELLED",
      });

      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "CANCELLED",
          }),
        })
      );
    });
  });

  describe("getWorkerLiveMetrics", () => {
    it("should return queue counts and database summary metrics", async () => {
      vi.spyOn(prisma.ratingReview, "count").mockResolvedValue(500);

      const caller = migrationRouter.createCaller({
        prisma,
        user: {
          id: "admin-id",
          role: Role.SUPER_ADMIN,
        },
        req: {} as any,
        res: {} as any,
      } as any);

      const metrics = await caller.getWorkerLiveMetrics();

      expect(metrics.isSuperAdmin).toBe(true);
      expect(metrics.databaseMetrics).toBeDefined();
      expect(metrics.importQueue).toBeDefined();
      expect(metrics.ocrQueue).toBeDefined();
      expect(metrics.redisStatus).toBeDefined();
    });
  });

  describe("getQueueJobs is Super Admin only", () => {
    const failedJob = {
      id: "job-42",
      name: "import-batch",
      data: { filePath: "/srv/goro/uploads/migration/arsip.xlsx", uploadedById: "pegawai-user-id" },
      progress: 40,
      timestamp: 1795700000000,
      processedOn: 1795700001000,
      finishedOn: 1795700002000,
      attemptsMade: 3,
      failedReason: "ENOENT: no such file or directory, open '/srv/goro/uploads/migration/arsip.xlsx'",
      stacktrace: ["Error: ENOENT", "    at readFile (node:fs)", "    at processBatch (worker.ts:88)"],
    };

    function callerFor(role: Role) {
      return migrationRouter.createCaller({
        prisma,
        user: { id: `${role}-id`, name: role, username: role, role, up3Id: null, ulpId: null },
        req: {} as any,
      } as any);
    }

    beforeEach(() => {
      vi.spyOn(importQueue, "getJobCounts").mockResolvedValue({ failed: 1 } as any);
      vi.spyOn(importQueue, "getJobs").mockResolvedValue([failedJob] as any);
    });

    it("rejects Pegawai before any job is read", async () => {
      await expect(
        callerFor(Role.PEGAWAI).getQueueJobs({ queueName: "import", status: "failed" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(importQueue.getJobs).not.toHaveBeenCalled();
    });

    it("shows Super Admin the full payload, stack trace and failure reason", async () => {
      const result = await callerFor(Role.SUPER_ADMIN).getQueueJobs({ queueName: "import", status: "failed" });

      expect(result.jobs[0]).toMatchObject({
        data: failedJob.data,
        stacktrace: failedJob.stacktrace,
        failedReason: failedJob.failedReason,
      });
    });
  });
});
