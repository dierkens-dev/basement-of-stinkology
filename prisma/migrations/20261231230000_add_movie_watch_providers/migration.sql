-- AlterTable
ALTER TABLE "Movie"
ADD COLUMN "watchProvidersJson" JSONB,
ADD COLUMN "watchProvidersRegion" TEXT,
ADD COLUMN "watchProvidersFetchedAt" TIMESTAMP(3),
ADD COLUMN "watchProvidersRefreshAttemptedAt" TIMESTAMP(3);
