import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Role } from "@prisma/client";
import { appRouter } from "@/server/routers/_app";
import prisma from "@/lib/prisma";
import redis from "@/lib/redis";
import type { SessionUser } from "@/types";

const runTag = String(Date.now() % 100_000).padStart(5, "0");
const up3Code = `UP3_T${runTag}`;
const otherUp3Code = `UP3_U${runTag}`;
const ulpCode = `ULP_T${runTag}`;

function caller(user: SessionUser | null) {
  return appRouter.createCaller({
    prisma,
    redis,
    user,
    ipAddress: "127.0.0.1",
    userAgent: "Vitest-Unit-Admin",
  });
}

describe("unit router: master data UP3 and ULP for Super Admin", () => {
  let admin: SessionUser;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const adminUser = await prisma.user.create({
      data: {
        username: `unitadmin_${runTag}`,
        email: `unitadmin_${runTag}@pln.co.id`,
        name: "Unit Admin Test",
        role: Role.SUPER_ADMIN,
      },
    });
    createdUserIds.push(adminUser.id);
    admin = {
      id: adminUser.id,
      username: adminUser.username,
      name: adminUser.name,
      role: Role.SUPER_ADMIN,
      up3Id: null,
      ulpId: null,
    };
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.uLP.deleteMany({ where: { code: { contains: runTag } } });
    await prisma.uP3.deleteMany({ where: { code: { contains: runTag } } });
    await prisma.$disconnect();
    redis.disconnect();
  });

  it("refuses every role except Super Admin", async () => {
    await expect(caller(null).unit.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    for (const role of [Role.PETUGAS_LAPANGAN, Role.PEGAWAI, Role.MANAGER]) {
      const user: SessionUser = { id: `x_${role}`, username: role, name: role, role, up3Id: null, ulpId: null };
      await expect(caller(user).unit.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        caller(user).unit.createUp3({ code: up3Code, name: "UP3 TEST" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("creates a UP3 and a ULP, normalising code and name to upper case", async () => {
    const up3 = await caller(admin).unit.createUp3({ code: up3Code.toLowerCase(), name: ` up3 uji ${runTag} ` });
    expect(up3.code).toBe(up3Code);
    expect(up3.name).toBe(`UP3 UJI ${runTag}`);

    const ulp = await caller(admin).unit.createUlp({
      code: ulpCode,
      name: `ULP Uji  ${runTag}`,
      up3Id: up3.id,
    });
    expect(ulp.name).toBe(`ULP UJI ${runTag}`);
    expect(ulp.up3Id).toBe(up3.id);

    const audit = await prisma.auditLog.findFirst({
      where: { userId: admin.id, action: "UNIT_ULP_CREATE", entityId: ulp.id },
    });
    expect(audit).not.toBeNull();
  });

  it("lists UP3 with their ULP and how many users and reviews use each unit", async () => {
    const { up3s } = await caller(admin).unit.list();
    const up3 = up3s.find((u) => u.code === up3Code);
    expect(up3).toBeDefined();
    expect(up3?.ulps.map((u) => u.code)).toEqual([ulpCode]);
    expect(up3?.userCount).toBe(0);
    expect(up3?.ulps[0].reviewCount).toBe(0);
  });

  it("rejects a duplicate code and a ULP name the import would confuse with another", async () => {
    const up3 = await prisma.uP3.findUniqueOrThrow({ where: { code: up3Code } });
    await expect(
      caller(admin).unit.createUp3({ code: up3Code, name: `UP3 LAIN ${runTag}` })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    // Batch Migrasi matches "ULP UJI-12345" and "ULP UJI 12345" to the same ULP.
    await expect(
      caller(admin).unit.createUlp({ code: `ULP_V${runTag}`, name: `ULP UJI-${runTag}`, up3Id: up3.id })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("rejects codes outside the UP3_/ULP_ format", async () => {
    await expect(
      caller(admin).unit.createUp3({ code: `ULP_X${runTag}`, name: "UP3 SALAH" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("blocks moving or deleting a unit that users still point at", async () => {
    const up3 = await prisma.uP3.findUniqueOrThrow({ where: { code: up3Code } });
    const ulp = await prisma.uLP.findUniqueOrThrow({ where: { code: ulpCode } });
    const other = await caller(admin).unit.createUp3({ code: otherUp3Code, name: `UP3 LAIN ${runTag}` });

    const officer = await prisma.user.create({
      data: {
        username: `unitofficer_${runTag}`,
        email: `unitofficer_${runTag}@pln.co.id`,
        name: "Officer",
        role: Role.PETUGAS_LAPANGAN,
        up3Id: up3.id,
        ulpId: ulp.id,
      },
    });
    createdUserIds.push(officer.id);

    await expect(
      caller(admin).unit.updateUlp({ id: ulp.id, code: ulpCode, name: ulp.name, up3Id: other.id })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller(admin).unit.deleteUlp({ id: ulp.id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller(admin).unit.deleteUp3({ id: up3.id })).rejects.toMatchObject({ code: "CONFLICT" });

    // Renaming stays allowed: the user keeps pointing at the same row.
    const renamed = await caller(admin).unit.updateUlp({
      id: ulp.id,
      code: ulpCode,
      name: `ULP UJI BARU ${runTag}`,
      up3Id: up3.id,
    });
    expect(renamed.name).toBe(`ULP UJI BARU ${runTag}`);

    await prisma.user.update({ where: { id: officer.id }, data: { up3Id: null, ulpId: null } });
  });

  it("moves and deletes a unit once nothing uses it", async () => {
    const ulp = await prisma.uLP.findUniqueOrThrow({ where: { code: ulpCode } });
    const other = await prisma.uP3.findUniqueOrThrow({ where: { code: otherUp3Code } });

    const moved = await caller(admin).unit.updateUlp({ id: ulp.id, code: ulpCode, name: ulp.name, up3Id: other.id });
    expect(moved.up3Id).toBe(other.id);

    await expect(caller(admin).unit.deleteUp3({ id: other.id })).rejects.toMatchObject({ code: "CONFLICT" });
    await caller(admin).unit.deleteUlp({ id: ulp.id });
    await caller(admin).unit.deleteUp3({ id: other.id });

    expect(await prisma.uP3.findUnique({ where: { code: otherUp3Code } })).toBeNull();
  });
});
