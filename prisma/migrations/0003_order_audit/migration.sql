BEGIN;
-- Legacy timestamps are unknown. Set the default only after adding the column.
ALTER TABLE "Order" ADD COLUMN "createdAt" TIMESTAMP(3),
                    ADD COLUMN "paidAt" TIMESTAMP(3);
ALTER TABLE "Order" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT "Order_months_check" CHECK ("months" IN (1, 3, 12)),
  ADD CONSTRAINT "Order_paidAt_check" CHECK ("paid" OR "paidAt" IS NULL);
CREATE INDEX "Order_uid_createdAt_idx" ON "Order" ("uid", "createdAt");
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_version_check" CHECK ("version" >= 0);
ALTER TABLE "Challenge" ADD CONSTRAINT "Challenge_attempts_check" CHECK ("attempts" >= 0);
COMMIT;
