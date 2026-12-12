-- 认领租约：支持进程崩溃后按租约过期恢复扫描导入
ALTER TABLE "FileAsset" ADD COLUMN "leaseUntil" DATETIME;
CREATE INDEX IF NOT EXISTS "FileAsset_leaseUntil_idx" ON "FileAsset"("leaseUntil");
