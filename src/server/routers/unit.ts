import { z } from "zod";
import { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { router, adminProcedure } from "../trpc";
import { logAuditEvent } from "../services/auditService";
import { describeUnitUsage, ulpLookupKey } from "@/lib/unitNames";
import { ulpInputSchema, up3InputSchema } from "@/lib/validators/unit";
import type { Context } from "../context";

type Db = Context["prisma"];

const idInput = z.object({ id: z.string().min(1) });

function conflict(message: string): never {
  throw new TRPCError({ code: "CONFLICT", message });
}

/** The DB keeps codes unique, but a race between two admins still lands here as P2002. */
function rethrowUniqueViolation(error: unknown, code: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    conflict(`Kode ${code} sudah dipakai unit lain.`);
  }
  throw error;
}

async function assertUp3CodeFree(db: Db, code: string, exceptId?: string) {
  const owner = await db.uP3.findUnique({ where: { code }, select: { id: true, name: true } });
  if (owner && owner.id !== exceptId) conflict(`Kode ${code} sudah dipakai ${owner.name}.`);
}

async function assertUp3NameFree(db: Db, name: string, exceptId?: string) {
  const owner = await db.uP3.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { code: true },
  });
  if (owner) conflict(`Nama ${name} sudah dipakai UP3 ${owner.code}.`);
}

async function assertUlpCodeFree(db: Db, code: string, exceptId?: string) {
  const owner = await db.uLP.findUnique({ where: { code }, select: { id: true, name: true } });
  if (owner && owner.id !== exceptId) conflict(`Kode ${code} sudah dipakai ${owner.name}.`);
}

// Batch Migrasi finds a ULP by ulpLookupKey, so two ULP whose names reduce to the same key would make imports ambiguous.
async function assertUlpNameFree(db: Db, name: string, exceptId?: string) {
  const key = ulpLookupKey(name);
  const ulps = await db.uLP.findMany({ select: { id: true, name: true } });
  const clash = ulps.find((ulp) => ulp.id !== exceptId && ulpLookupKey(ulp.name) === key);
  if (clash) conflict(`Nama ${name} akan tertukar dengan ${clash.name} saat impor spreadsheet. Pakai nama lain.`);
}

async function ulpUsage(db: Db, ulpId: string) {
  const [userCount, reviewCount] = await Promise.all([
    db.user.count({ where: { ulpId } }),
    db.ratingReview.count({ where: { ulpId } }),
  ]);
  return { userCount, reviewCount };
}

async function up3Usage(db: Db, up3Id: string) {
  const [ulpCount, userCount, reviewCount] = await Promise.all([
    db.uLP.count({ where: { up3Id } }),
    db.user.count({ where: { up3Id } }),
    db.ratingReview.count({ where: { up3Id } }),
  ]);
  return { ulpCount, userCount, reviewCount };
}

export const unitRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const up3s = await ctx.prisma.uP3.findMany({
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        _count: { select: { users: true, reviews: true } },
        ulps: {
          orderBy: { code: "asc" },
          select: {
            id: true,
            code: true,
            name: true,
            up3Id: true,
            _count: { select: { users: true, reviews: true } },
          },
        },
      },
    });

    return {
      up3s: up3s.map((up3) => ({
        id: up3.id,
        code: up3.code,
        name: up3.name,
        userCount: up3._count.users,
        reviewCount: up3._count.reviews,
        ulps: up3.ulps.map((ulp) => ({
          id: ulp.id,
          code: ulp.code,
          name: ulp.name,
          up3Id: ulp.up3Id,
          userCount: ulp._count.users,
          reviewCount: ulp._count.reviews,
        })),
      })),
    };
  }),

  createUp3: adminProcedure.input(up3InputSchema).mutation(async ({ ctx, input }) => {
    await assertUp3CodeFree(ctx.prisma, input.code);
    await assertUp3NameFree(ctx.prisma, input.name);
    const up3 = await ctx.prisma.uP3.create({ data: input }).catch((e) => rethrowUniqueViolation(e, input.code));

    await logAuditEvent({
      userId: ctx.user.id,
      action: "UNIT_UP3_CREATE",
      entityType: "UP3",
      entityId: up3.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { code: up3.code, name: up3.name },
    });
    return up3;
  }),

  updateUp3: adminProcedure
    .input(up3InputSchema.extend({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const before = await ctx.prisma.uP3.findUnique({ where: { id: input.id } });
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "UP3 tidak ditemukan." });

      await assertUp3CodeFree(ctx.prisma, input.code, input.id);
      await assertUp3NameFree(ctx.prisma, input.name, input.id);
      const up3 = await ctx.prisma.uP3
        .update({ where: { id: input.id }, data: { code: input.code, name: input.name } })
        .catch((e) => rethrowUniqueViolation(e, input.code));

      await logAuditEvent({
        userId: ctx.user.id,
        action: "UNIT_UP3_UPDATE",
        entityType: "UP3",
        entityId: up3.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { before: { code: before.code, name: before.name }, after: { code: up3.code, name: up3.name } },
      });
      return up3;
    }),

  deleteUp3: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const up3 = await ctx.prisma.uP3.findUnique({ where: { id: input.id } });
    if (!up3) throw new TRPCError({ code: "NOT_FOUND", message: "UP3 tidak ditemukan." });

    const usage = await up3Usage(ctx.prisma, up3.id);
    if (usage.ulpCount + usage.userCount + usage.reviewCount > 0) {
      conflict(
        `${up3.name} masih dipakai oleh ${describeUnitUsage([
          [usage.ulpCount, "ULP"],
          [usage.userCount, "pengguna"],
          [usage.reviewCount, "ulasan"],
        ])}.`
      );
    }

    await ctx.prisma.uP3.delete({ where: { id: up3.id } });
    await logAuditEvent({
      userId: ctx.user.id,
      action: "UNIT_UP3_DELETE",
      entityType: "UP3",
      entityId: up3.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { code: up3.code, name: up3.name },
    });
    return { success: true };
  }),

  createUlp: adminProcedure.input(ulpInputSchema).mutation(async ({ ctx, input }) => {
    const parent = await ctx.prisma.uP3.findUnique({ where: { id: input.up3Id }, select: { id: true } });
    if (!parent) throw new TRPCError({ code: "BAD_REQUEST", message: "UP3 induk tidak ditemukan." });

    await assertUlpCodeFree(ctx.prisma, input.code);
    await assertUlpNameFree(ctx.prisma, input.name);
    const ulp = await ctx.prisma.uLP.create({ data: input }).catch((e) => rethrowUniqueViolation(e, input.code));

    await logAuditEvent({
      userId: ctx.user.id,
      action: "UNIT_ULP_CREATE",
      entityType: "ULP",
      entityId: ulp.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { code: ulp.code, name: ulp.name, up3Id: ulp.up3Id },
    });
    return ulp;
  }),

  updateUlp: adminProcedure
    .input(ulpInputSchema.extend({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const before = await ctx.prisma.uLP.findUnique({ where: { id: input.id } });
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "ULP tidak ditemukan." });

      // Reviews and users store their UP3 next to the ULP, so moving a used ULP would split the report.
      if (input.up3Id !== before.up3Id) {
        const parent = await ctx.prisma.uP3.findUnique({ where: { id: input.up3Id }, select: { id: true } });
        if (!parent) throw new TRPCError({ code: "BAD_REQUEST", message: "UP3 induk tidak ditemukan." });

        const usage = await ulpUsage(ctx.prisma, before.id);
        if (usage.userCount + usage.reviewCount > 0) {
          conflict(
            `${before.name} tidak bisa dipindah ke UP3 lain karena masih dipakai oleh ${describeUnitUsage([
              [usage.userCount, "pengguna"],
              [usage.reviewCount, "ulasan"],
            ])}.`
          );
        }
      }

      await assertUlpCodeFree(ctx.prisma, input.code, input.id);
      await assertUlpNameFree(ctx.prisma, input.name, input.id);
      const ulp = await ctx.prisma.uLP
        .update({
          where: { id: input.id },
          data: { code: input.code, name: input.name, up3Id: input.up3Id },
        })
        .catch((e) => rethrowUniqueViolation(e, input.code));

      await logAuditEvent({
        userId: ctx.user.id,
        action: "UNIT_ULP_UPDATE",
        entityType: "ULP",
        entityId: ulp.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: {
          before: { code: before.code, name: before.name, up3Id: before.up3Id },
          after: { code: ulp.code, name: ulp.name, up3Id: ulp.up3Id },
        },
      });
      return ulp;
    }),

  deleteUlp: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const ulp = await ctx.prisma.uLP.findUnique({ where: { id: input.id } });
    if (!ulp) throw new TRPCError({ code: "NOT_FOUND", message: "ULP tidak ditemukan." });

    // User.ulpId is optional, so Prisma would silently unassign officers instead of failing.
    const usage = await ulpUsage(ctx.prisma, ulp.id);
    if (usage.userCount + usage.reviewCount > 0) {
      conflict(
        `${ulp.name} masih dipakai oleh ${describeUnitUsage([
          [usage.userCount, "pengguna"],
          [usage.reviewCount, "ulasan"],
        ])}.`
      );
    }

    await ctx.prisma.uLP.delete({ where: { id: ulp.id } });
    await logAuditEvent({
      userId: ctx.user.id,
      action: "UNIT_ULP_DELETE",
      entityType: "ULP",
      entityId: ulp.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { code: ulp.code, name: ulp.name, up3Id: ulp.up3Id },
    });
    return { success: true };
  }),
});
