-- 补齐历史缺失的 FileAsset 表（此前仅通过 db push 同步），并建立扫描导入幂等所需的唯一索引
CREATE TABLE IF NOT EXISTS "FileAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "path" TEXT,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FileAsset_userId_idx" ON "FileAsset"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "FileAsset_userId_purpose_path_key" ON "FileAsset"("userId", "purpose", "path");
