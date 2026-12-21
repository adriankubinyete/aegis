-- Access groups, and Aegis without an organization and an application of its own.
-- Spec: docs/superpowers/specs/2026-12-19-access-groups-design.md. Tables first, then the data, then what is left over goes.

-- AlterTable
ALTER TABLE "Invitation" ADD COLUMN     "groupIds" UUID[] DEFAULT ARRAY[]::UUID[];

-- CreateTable
CREATE TABLE "AppSuspension" (
    "orgMemberId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppSuspension_pkey" PRIMARY KEY ("orgMemberId","applicationId")
);

-- CreateTable
CREATE TABLE "OrgGroup" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrgGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrgGroupApp" (
    "groupId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,

    CONSTRAINT "OrgGroupApp_pkey" PRIMARY KEY ("groupId","applicationId")
);

-- CreateTable
CREATE TABLE "OrgGroupRole" (
    "groupId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,

    CONSTRAINT "OrgGroupRole_pkey" PRIMARY KEY ("groupId","roleId")
);

-- CreateTable
CREATE TABLE "OrgGroupMember" (
    "groupId" UUID NOT NULL,
    "orgMemberId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrgGroupMember_pkey" PRIMARY KEY ("groupId","orgMemberId")
);

-- CreateTable
CREATE TABLE "AegisMember" (
    "userId" UUID NOT NULL,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AegisMember_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "AegisGroup" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AegisGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AegisGroupMember" (
    "groupId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "AegisGroupMember_pkey" PRIMARY KEY ("groupId","userId")
);

-- CreateTable
CREATE TABLE "CompanyRole" (
    "role" "OrgRole" NOT NULL,
    "permissions" TEXT[],

    CONSTRAINT "CompanyRole_pkey" PRIMARY KEY ("role")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrgGroup_orgId_name_key" ON "OrgGroup"("orgId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "OrgGroup_id_orgId_key" ON "OrgGroup"("id", "orgId");

-- CreateIndex
CREATE INDEX "OrgGroupMember_orgMemberId_idx" ON "OrgGroupMember"("orgMemberId");

-- CreateIndex
CREATE UNIQUE INDEX "AegisGroup_name_key" ON "AegisGroup"("name");

-- CreateIndex
CREATE INDEX "AegisGroupMember_userId_idx" ON "AegisGroupMember"("userId");

-- AddForeignKey
ALTER TABLE "AppSuspension" ADD CONSTRAINT "AppSuspension_orgMemberId_orgId_fkey" FOREIGN KEY ("orgMemberId", "orgId") REFERENCES "OrgMember"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppSuspension" ADD CONSTRAINT "AppSuspension_orgId_applicationId_fkey" FOREIGN KEY ("orgId", "applicationId") REFERENCES "OrgApplication"("orgId", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroup" ADD CONSTRAINT "OrgGroup_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupApp" ADD CONSTRAINT "OrgGroupApp_groupId_orgId_fkey" FOREIGN KEY ("groupId", "orgId") REFERENCES "OrgGroup"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupApp" ADD CONSTRAINT "OrgGroupApp_orgId_applicationId_fkey" FOREIGN KEY ("orgId", "applicationId") REFERENCES "OrgApplication"("orgId", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupRole" ADD CONSTRAINT "OrgGroupRole_groupId_applicationId_fkey" FOREIGN KEY ("groupId", "applicationId") REFERENCES "OrgGroupApp"("groupId", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupRole" ADD CONSTRAINT "OrgGroupRole_roleId_applicationId_fkey" FOREIGN KEY ("roleId", "applicationId") REFERENCES "Role"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupMember" ADD CONSTRAINT "OrgGroupMember_groupId_orgId_fkey" FOREIGN KEY ("groupId", "orgId") REFERENCES "OrgGroup"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgGroupMember" ADD CONSTRAINT "OrgGroupMember_orgMemberId_orgId_fkey" FOREIGN KEY ("orgMemberId", "orgId") REFERENCES "OrgMember"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AegisMember" ADD CONSTRAINT "AegisMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AegisGroupMember" ADD CONSTRAINT "AegisGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "AegisGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AegisGroupMember" ADD CONSTRAINT "AegisGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AegisMember"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------------------------------------------------

INSERT INTO "AppSuspension" ("orgMemberId", "orgId", "applicationId", "createdAt")
  SELECT "orgMemberId", "orgId", "applicationId", "suspendedAt" FROM "AppAccess" WHERE "suspendedAt" IS NOT NULL;

-- platform OWNER -> admin. A suspended membership gave nothing, so it gives nothing now.
INSERT INTO "AegisMember" ("userId", "admin")
  SELECT m."userId", true FROM "OrgMember" m JOIN "Organization" o ON o."id" = m."orgId"
  WHERE o."kind" = 'PLATFORM' AND m."orgRole" = 'OWNER' AND m."status" = 'ACTIVE';

-- platform ADMIN -> one group, with the name and the permissions (edited or not) of the staff role
INSERT INTO "AegisGroup" ("id", "name", "permissions")
  SELECT gen_random_uuid(), r."name", ARRAY(
    SELECT p."resource" || ':' || p."action" FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId"
    WHERE rp."roleId" = r."id" ORDER BY 1)
  FROM "Role" r JOIN "Application" a ON a."id" = r."applicationId" AND a."system"
  WHERE r."systemKey" = 'STAFF' AND EXISTS (
    SELECT 1 FROM "OrgMember" m JOIN "Organization" o ON o."id" = m."orgId"
    WHERE o."kind" = 'PLATFORM' AND m."orgRole" = 'ADMIN' AND m."status" = 'ACTIVE');
INSERT INTO "AegisMember" ("userId")
  SELECT m."userId" FROM "OrgMember" m JOIN "Organization" o ON o."id" = m."orgId"
  WHERE o."kind" = 'PLATFORM' AND m."orgRole" = 'ADMIN' AND m."status" = 'ACTIVE' AND EXISTS (SELECT 1 FROM "AegisGroup");
INSERT INTO "AegisGroupMember" ("groupId", "userId")
  SELECT g."id", m."userId" FROM "AegisGroup" g, "AegisMember" m WHERE NOT m."admin";

-- what each role may do inside a company, as it was edited; only what counts in a company
INSERT INTO "CompanyRole" ("role", "permissions")
  SELECT r."systemKey"::"OrgRole", ARRAY(
    SELECT p."resource" || ':' || p."action" FROM "RolePermission" rp JOIN "Permission" p ON p."id" = rp."permissionId"
    WHERE rp."roleId" = r."id" AND p."resource" || ':' || p."action" IN
      ('orgs:update', 'members:read', 'members:invite', 'members:manage', 'members.roles:manage', 'access:assign',
       'access:assign_all', 'access.grants:manage', 'users:read', 'audit:read')
    ORDER BY 1)
  FROM "Role" r JOIN "Application" a ON a."id" = r."applicationId" AND a."system"
  WHERE r."systemKey" IN ('OWNER', 'ADMIN', 'MEMBER');

-- nobody may be locked out: stop here, with nothing changed, if a platform had owners and none became admin
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "OrgMember" m JOIN "Organization" o ON o."id" = m."orgId" WHERE o."kind" = 'PLATFORM')
     AND NOT EXISTS (SELECT 1 FROM "AegisMember" m JOIN "User" u ON u."id" = m."userId" WHERE m."admin" AND u."status" = 'ACTIVE') THEN
    RAISE EXCEPTION 'No active platform owner: Aegis would be left without an admin';
  END IF;
END $$;

-- the Aegis application, with the roles and exceptions given in it
DELETE FROM "OrgApplication" oa USING "Application" a WHERE a."id" = oa."applicationId" AND a."system";
DELETE FROM "Application" WHERE "system";
-- the Aegis organization. One that uses another application stays, as an ordinary company: nobody loses that application.
DELETE FROM "Organization" o WHERE o."kind" = 'PLATFORM' AND NOT EXISTS (SELECT 1 FROM "OrgApplication" oa WHERE oa."orgId" = o."id");

-- ---------------------------------------------------------------------------------------------------------------------
-- What is left over
-- ---------------------------------------------------------------------------------------------------------------------

DROP INDEX "Organization_single_platform";
DROP INDEX "Role_applicationId_systemKey_key";
DROP TRIGGER "AppAccess_webhook" ON "AppAccess";
ALTER TABLE "Organization" DROP COLUMN "kind";
ALTER TABLE "Application" DROP COLUMN "system";
ALTER TABLE "Role" DROP COLUMN "systemKey";
ALTER TABLE "AppAccess" DROP COLUMN "suspendedAt";
DROP TYPE "OrgKind";

-- ---------------------------------------------------------------------------------------------------------------------
-- Webhooks: access that comes from a group counts like direct access
-- ---------------------------------------------------------------------------------------------------------------------

-- who may use which application, and where: directly or through a group (suspensions aside)
CREATE VIEW "AppMember" AS
  SELECT a."applicationId", a."orgId", a."orgMemberId", m."userId"
    FROM "AppAccess" a JOIN "OrgMember" m ON m."id" = a."orgMemberId"
  UNION
  SELECT ga."applicationId", ga."orgId", gm."orgMemberId", m."userId"
    FROM "OrgGroupApp" ga JOIN "OrgGroupMember" gm ON gm."groupId" = ga."groupId" JOIN "OrgMember" m ON m."id" = gm."orgMemberId";

-- aegis_wh_access works on any row with orgMemberId, orgId and applicationId
CREATE TRIGGER "AppAccess_webhook" AFTER INSERT OR DELETE ON "AppAccess"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_access();
CREATE TRIGGER "AppSuspension_webhook" AFTER INSERT OR DELETE ON "AppSuspension"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_access();

-- one person enters or leaves a group: every application of the group
CREATE FUNCTION aegis_wh_group_member() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(ga."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgGroupApp" ga, "OrgMember" m WHERE ga."groupId" = r."groupId" AND m."id" = r."orgMemberId";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgGroupMember_webhook" AFTER INSERT OR DELETE ON "OrgGroupMember"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_group_member();

-- a group opens or closes an application, or changes its roles in it: everyone in the group. When the org's use of the
-- application is gone too, that event tells it.
CREATE FUNCTION aegis_wh_group_app() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(r."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgGroupMember" gm JOIN "OrgMember" m ON m."id" = gm."orgMemberId"
    JOIN "OrgApplication" o ON o."orgId" = gm."orgId" AND o."applicationId" = r."applicationId"
    WHERE gm."groupId" = r."groupId";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgGroupApp_webhook" AFTER INSERT OR DELETE ON "OrgGroupApp"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_group_app();
CREATE TRIGGER "OrgGroupRole_webhook" AFTER INSERT OR DELETE ON "OrgGroupRole"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_group_app();

-- BEFORE a delete: its applications and its people are still there. An org being deleted tells it once, not per person.
CREATE FUNCTION aegis_wh_group() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(ga."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgGroupApp" ga JOIN "OrgGroupMember" gm ON gm."groupId" = ga."groupId" JOIN "OrgMember" m ON m."id" = gm."orgMemberId"
    WHERE ga."groupId" = OLD."id" AND EXISTS (SELECT 1 FROM "Organization" o WHERE o."id" = OLD."orgId");
  RETURN OLD;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgGroup_webhook_delete" BEFORE DELETE ON "OrgGroup"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_group();

CREATE OR REPLACE FUNCTION aegis_wh_role() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(a."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "AppAccessRole" ar JOIN "AppAccess" a ON a."id" = ar."appAccessId" JOIN "OrgMember" m ON m."id" = a."orgMemberId"
    WHERE ar."roleId" = NEW."id";
  PERFORM aegis_webhook(gr."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgGroupRole" gr JOIN "OrgGroupMember" gm ON gm."groupId" = gr."groupId" JOIN "OrgMember" m ON m."id" = gm."orgMemberId"
    WHERE gr."roleId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION aegis_wh_member() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(a."applicationId", 'member.updated', r."orgId", r."userId")
    FROM "AppMember" a WHERE a."orgMemberId" = r."id" AND EXISTS (SELECT 1 FROM "Organization" o WHERE o."id" = r."orgId");
  RETURN r;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION aegis_wh_user() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(a."applicationId", 'member.updated', a."orgId", a."userId") FROM "AppMember" a WHERE a."userId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION aegis_wh_user_deleted() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(x."applicationId", 'user.deleted', NULL, OLD."id")
    FROM (SELECT DISTINCT a."applicationId" FROM "AppMember" a WHERE a."userId" = OLD."id") x;
  RETURN OLD;
END $$ LANGUAGE plpgsql;
