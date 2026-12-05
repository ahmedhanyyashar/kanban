import type { Prisma } from "@/generated/prisma/client";

/**
 * Holds a column's row until the transaction ends. A new task takes the column's last position plus a
 * step; without the hold, two simultaneous creates read the same last position and share it.
 */
export async function lockColumn(
  tx: Prisma.TransactionClient,
  columnId: string,
) {
  await tx.$queryRaw`SELECT 1 FROM "column" WHERE "id" = ${columnId}::uuid FOR UPDATE`;
}
