-- 独立清理锁：清理中的资产不被导入接管，且导出下载租约语义不做复用
ALTER TABLE "FileAsset" ADD COLUMN "cleaningUntil" DATETIME;
