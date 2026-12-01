import type { PrismaClient } from "@prisma/client";

/**
 * True when the ULP exists and sits under the given UP3.
 */
export async function isValidUnitPair(
  db: Pick<PrismaClient, "uLP">,
  up3Id: string,
  ulpId: string
): Promise<boolean> {
  const ulp = await db.uLP.findFirst({ where: { id: ulpId, up3Id }, select: { id: true } });
  return ulp !== null;
}

/** Display names of a UP3/ULP pair, or null when the pair is incomplete or does not exist. */
export async function findUnitNames(
  db: Pick<PrismaClient, "uLP">,
  up3Id: string | null | undefined,
  ulpId: string | null | undefined
): Promise<{ up3Name: string; ulpName: string } | null> {
  if (!up3Id || !ulpId) return null;
  const ulp = await db.uLP.findFirst({
    where: { id: ulpId, up3Id },
    select: { name: true, up3: { select: { name: true } } },
  });
  return ulp ? { up3Name: ulp.up3.name, ulpName: ulp.name } : null;
}
