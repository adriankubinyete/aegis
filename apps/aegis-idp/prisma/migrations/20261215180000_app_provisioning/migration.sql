-- An application may manage organizations and members through /v1 (client credentials), inside what staff handed to it.
ALTER TABLE "Application" ADD COLUMN "provisioning" BOOLEAN NOT NULL DEFAULT false;

-- per org: may the app manage it, the app's own id for it, and "closed for this app"
ALTER TABLE "OrgApplication" ADD COLUMN "managed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "OrgApplication" ADD COLUMN "externalRef" TEXT;
ALTER TABLE "OrgApplication" ADD COLUMN "suspendedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "OrgApplication_applicationId_externalRef_key" ON "OrgApplication"("applicationId", "externalRef");
ALTER TABLE "AppAccess" ADD COLUMN "suspendedAt" TIMESTAMP(3);

-- which application made it (no FK: the fact outlives the application)
ALTER TABLE "Organization" ADD COLUMN "createdByAppId" UUID;
ALTER TABLE "User" ADD COLUMN "createdByAppId" UUID;
ALTER TABLE "OrgMember" ADD COLUMN "createdByAppId" UUID;

ALTER TABLE "Invitation" ADD COLUMN "applicationId" UUID;
ALTER TABLE "Invitation" ALTER COLUMN "invitedById" DROP NOT NULL;

ALTER TABLE "AuditEvent" ADD COLUMN "actorAppId" UUID;
