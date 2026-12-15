-- AlterTable: when the icon last changed (null = no icon); the URL carries it so browsers can cache forever
ALTER TABLE "Application" ADD COLUMN "iconUpdatedAt" TIMESTAMP(3);

-- CreateTable: the image bytes live apart from the application row (that row is cached and read on every /token)
CREATE TABLE "AppIcon" (
    "applicationId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "AppIcon_pkey" PRIMARY KEY ("applicationId")
);

-- AddForeignKey
ALTER TABLE "AppIcon" ADD CONSTRAINT "AppIcon_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
