-- AlterTable: when the image last changed (null = none); the console puts it in the URL to bust caches
ALTER TABLE "Organization" ADD COLUMN "iconUpdatedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "avatarUpdatedAt" TIMESTAMP(3);

-- CreateTable: the bytes live apart from the rows that are listed everywhere
CREATE TABLE "OrgIcon" (
    "orgId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "OrgIcon_pkey" PRIMARY KEY ("orgId")
);
CREATE TABLE "UserAvatar" (
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "OrgIcon" ADD CONSTRAINT "OrgIcon_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserAvatar" ADD CONSTRAINT "UserAvatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
