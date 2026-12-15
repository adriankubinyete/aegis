-- AlterTable: the system app (aegis) cannot be deleted, renamed or lose its permissions
ALTER TABLE "Application" ADD COLUMN "system" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: a role the code knows (OWNER, ADMIN, MEMBER, STAFF of the aegis app); null = an ordinary role
ALTER TABLE "Role" ADD COLUMN "systemKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Role_applicationId_systemKey_key" ON "Role"("applicationId", "systemKey");
