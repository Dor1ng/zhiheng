import { PrismaClient } from "@prisma/client";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

export async function cleanup(db, apply = false) {
  const now = new Date();
  return db.$transaction(
    async (tx) => {
      const stale = {
        draft: { not: null },
        updated: { lt: new Date(+now - 30 * 86400000) },
        report: null,
      };
      const expired = { expires: { lte: now } };
      const temporary = {
        OR: [{ email: null }, { email: { endsWith: "@demo.invalid" } }],
        sessions: { none: { expires: { gt: now } } },
      };
      const users = await tx.user.findMany({
        where: temporary,
        select: { id: true },
        take: 1000,
      });
      const uid = { in: users.map((u) => u.id) };
      const records = { OR: [{ uid }, stale] };
      const counts = {
        apply,
        temporaryBatch: users.length,
        drafts: await tx.assessment.count({ where: stale }),
        reports: await tx.report.count({ where: { record: { uid } } }),
        sessions: await tx.session.count({ where: expired }),
        codes: await tx.challenge.count({ where: expired }),
        quotas: await tx.quota.count({ where: expired }),
        orders: await tx.order.count({ where: { uid } }),
        subscriptions: await tx.subscription.count({ where: { uid } }),
      };
      if (apply) {
        await tx.challenge.deleteMany({ where: expired });
        await tx.quota.deleteMany({ where: expired });
        await tx.session.deleteMany({ where: expired });
        await tx.report.deleteMany({ where: { record: { uid } } });
        await tx.assessment.deleteMany({ where: records });
        await tx.order.deleteMany({ where: { uid } });
        await tx.subscription.deleteMany({ where: { uid } });
        await tx.user.deleteMany({ where: { id: uid, ...temporary } });
      }
      return counts;
    },
    { isolationLevel: "Serializable", timeout: 30000 },
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const db = new PrismaClient();
  const loop = process.argv.includes("--loop");
  try {
    do {
      console.log(
        await cleanup(
          db,
          process.argv.includes("--apply") ||
            (loop && process.env.CLEANUP_APPLY === "1"),
        ),
      );
      if (loop) await sleep(3600000);
    } while (loop);
  } finally {
    await db.$disconnect();
  }
}
