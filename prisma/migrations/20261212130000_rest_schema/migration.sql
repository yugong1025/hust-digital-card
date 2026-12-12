-- CreateTable
CREATE TABLE IF NOT EXISTS "BusinessCard" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'autumn',
    "qrImageUrl" TEXT,
    "qrImageHash" TEXT,
    "qrMatrix" TEXT,
    "qrMatrixStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "qrMatrixVersion" INTEGER NOT NULL DEFAULT 0,
    "qrUpdatedAt" DATETIME,
    "sceneConfig" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BusinessCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Showcase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cardId" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "layoutConfig" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Showcase_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "BusinessCard" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ShowcaseItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "showcaseId" TEXT NOT NULL,
    "title" TEXT,
    "category" TEXT,
    "description" TEXT,
    "imageUrl" TEXT,
    "modelUrl" TEXT,
    "positionX" REAL NOT NULL DEFAULT 0,
    "positionY" REAL NOT NULL DEFAULT 0,
    "positionZ" REAL NOT NULL DEFAULT 0,
    "rotationX" REAL NOT NULL DEFAULT 0,
    "rotationY" REAL NOT NULL DEFAULT 0,
    "rotationZ" REAL NOT NULL DEFAULT 0,
    "scale" REAL NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "projectId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ShowcaseItem_showcaseId_fkey" FOREIGN KEY ("showcaseId") REFERENCES "Showcase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ShowcaseItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TEXT,
    "endDate" TEXT,
    "role" TEXT,
    "imageUrl" TEXT,
    "externalUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "UserVisibility" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "fieldKey" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "UserVisibility_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ScanTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "providerTaskId" TEXT,
    "modelUrl" TEXT,
    "error" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ScanTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE IF NOT EXISTS "new_Profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "college" TEXT,
    "major" TEXT,
    "intro" TEXT,
    "nickname" TEXT,
    "avatarUrl" TEXT,
    "grade" TEXT,
    "bio" TEXT,
    "studentId" TEXT,
    "phone" TEXT,
    "wechat" TEXT,
    "email" TEXT,
    "website" TEXT,
    "github" TEXT,
    "researchDirection" TEXT,
    "interests" TEXT,
    "skills" TEXT,
    "tags" TEXT,
    "motto" TEXT,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Profile" ("college", "id", "intro", "major", "name", "userId") SELECT "college", "id", "intro", "major", "name", "userId" FROM "Profile";
DROP TABLE "Profile";
ALTER TABLE "new_Profile" RENAME TO "Profile";
CREATE UNIQUE INDEX IF NOT EXISTS "Profile_userId_key" ON "Profile"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessCard_userId_key" ON "BusinessCard"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Showcase_cardId_key" ON "Showcase"("cardId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ShowcaseItem_showcaseId_idx" ON "ShowcaseItem"("showcaseId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ShowcaseItem_projectId_idx" ON "ShowcaseItem"("projectId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_userId_idx" ON "Project"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Project_userId_sourceType_sourceId_key" ON "Project"("userId", "sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "UserVisibility_userId_fieldKey_key" ON "UserVisibility"("userId", "fieldKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ScanTask_userId_createdAt_idx" ON "ScanTask"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ScanTask_userId_idempotencyKey_key" ON "ScanTask"("userId", "idempotencyKey");

