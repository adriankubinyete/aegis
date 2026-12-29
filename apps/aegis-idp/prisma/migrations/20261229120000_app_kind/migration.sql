-- The kind of an application, and "every member of the organization enters" for the integrated ones.
CREATE TYPE "AppKind" AS ENUM ('CONTROLLED', 'INTEGRATED');
ALTER TABLE "Application" ADD COLUMN "kind" "AppKind" NOT NULL DEFAULT 'CONTROLLED';
ALTER TABLE "OrgApplication" ADD COLUMN "everyone" BOOLEAN NOT NULL DEFAULT false;
-- an application that manages the people of an org says who enters there
ALTER TABLE "OrgApplication" ADD CONSTRAINT "OrgApplication_managed_or_everyone" CHECK (NOT ("managed" AND "everyone"));

-- who may use which application, and where: directly, through a group, or as any member (suspensions aside)
CREATE OR REPLACE VIEW "AppMember" AS
  SELECT a."applicationId", a."orgId", a."orgMemberId", m."userId"
    FROM "AppAccess" a JOIN "OrgMember" m ON m."id" = a."orgMemberId"
  UNION
  SELECT ga."applicationId", ga."orgId", gm."orgMemberId", m."userId"
    FROM "OrgGroupApp" ga JOIN "OrgGroupMember" gm ON gm."groupId" = ga."groupId" JOIN "OrgMember" m ON m."id" = gm."orgMemberId"
  UNION
  SELECT o."applicationId", o."orgId", m."id", m."userId"
    FROM "OrgApplication" o JOIN "OrgMember" m ON m."orgId" = o."orgId" WHERE o."everyone";

-- joining an org opens its "everyone" applications
CREATE TRIGGER "OrgMember_webhook_insert" AFTER INSERT ON "OrgMember"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_member();

-- opened to every member: tell each one. Closing it first gives the access to each person (AppAccess), which tells it.
CREATE FUNCTION aegis_wh_everyone() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(NEW."applicationId", 'member.updated', m."orgId", m."userId") FROM "OrgMember" m WHERE m."orgId" = NEW."orgId";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgApplication_webhook_everyone" AFTER UPDATE OF "everyone" ON "OrgApplication"
  FOR EACH ROW WHEN (NEW."everyone" AND NOT OLD."everyone") EXECUTE FUNCTION aegis_wh_everyone();

-- the roles an application receives appear or disappear with its kind
CREATE FUNCTION aegis_wh_app_kind() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(a."applicationId", 'member.updated', a."orgId", a."userId") FROM "AppMember" a WHERE a."applicationId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Application_webhook_kind" AFTER UPDATE OF "kind" ON "Application"
  FOR EACH ROW WHEN (OLD."kind" IS DISTINCT FROM NEW."kind") EXECUTE FUNCTION aegis_wh_app_kind();
