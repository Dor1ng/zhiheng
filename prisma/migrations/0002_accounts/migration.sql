ALTER TABLE "Assessment" ADD COLUMN "updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "Session_expires_idx" ON "Session"("expires");
CREATE INDEX "Session_uid_idx" ON "Session"("uid");
CREATE INDEX "Assessment_updated_idx" ON "Assessment"("updated");
CREATE INDEX "Assessment_uid_idx" ON "Assessment"("uid");
CREATE TABLE "Challenge" ("email" TEXT PRIMARY KEY, "digest" TEXT NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0, "expires" TIMESTAMP(3) NOT NULL);
CREATE TABLE "Quota" ("key" TEXT PRIMARY KEY, "used" INTEGER NOT NULL, "expires" TIMESTAMP(3) NOT NULL);
CREATE INDEX "Challenge_expires_idx" ON "Challenge"("expires");
CREATE INDEX "Quota_expires_idx" ON "Quota"("expires");
