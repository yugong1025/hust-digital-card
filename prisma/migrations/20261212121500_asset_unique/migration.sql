-- CreateIndex
CREATE UNIQUE INDEX "FileAsset_userId_purpose_path_key" ON "FileAsset"("userId", "purpose", "path");
