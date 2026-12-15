-- CMS02 — Additive content page foundation for admin-editable marketing pages.
--
-- Creates only the new enum, two new tables, their constraints and indexes.
-- No existing table is altered; no columns are dropped or renamed; no data is
-- inserted. Draft/published page rows and admin permissions are created later
-- by authorized service tasks.

-- CreateEnum
CREATE TYPE "ContentPageStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "ContentPage" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "status" "ContentPageStatus" NOT NULL DEFAULT 'DRAFT',
    "draftContent" JSONB NOT NULL,
    "publishedContent" JSONB,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "ContentPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentPageRevision" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedBy" TEXT,

    CONSTRAINT "ContentPageRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContentPage_key_key" ON "ContentPage"("key");

-- CreateIndex
CREATE INDEX "ContentPage_status_idx" ON "ContentPage"("status");

-- CreateIndex
CREATE INDEX "ContentPage_publishedAt_idx" ON "ContentPage"("publishedAt");

-- CreateIndex
CREATE INDEX "ContentPage_updatedBy_idx" ON "ContentPage"("updatedBy");

-- CreateIndex
CREATE INDEX "ContentPageRevision_pageId_idx" ON "ContentPageRevision"("pageId");

-- CreateIndex
CREATE INDEX "ContentPageRevision_publishedAt_idx" ON "ContentPageRevision"("publishedAt");

-- CreateIndex
CREATE INDEX "ContentPageRevision_publishedBy_idx" ON "ContentPageRevision"("publishedBy");

-- CreateIndex
CREATE UNIQUE INDEX "ContentPageRevision_pageId_revision_key" ON "ContentPageRevision"("pageId", "revision");

-- AddForeignKey
ALTER TABLE "ContentPage" ADD CONSTRAINT "ContentPage_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPageRevision" ADD CONSTRAINT "ContentPageRevision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "ContentPage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPageRevision" ADD CONSTRAINT "ContentPageRevision_publishedBy_fkey" FOREIGN KEY ("publishedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
