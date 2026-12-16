-- Webhooks: where each application listens, and the outbox that triggers fill in the same transaction as the change.
CREATE TABLE "WebhookEndpoint" (
    "applicationId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "previousSecret" TEXT,
    "previousUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("applicationId"),
    CONSTRAINT "WebhookEndpoint_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "WebhookDelivery" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "applicationId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "orgId" UUID,
    "userId" UUID,
    "messageId" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT timezone('utc', now()),
    "nextAt" TIMESTAMP(3) NOT NULL DEFAULT timezone('utc', now()),
    "claimedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "deliveredAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "lastStatus" INTEGER,
    "lastError" TEXT,
    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WebhookDelivery_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "WebhookDelivery_applicationId_createdAt_idx" ON "WebhookDelivery"("applicationId", "createdAt");
CREATE INDEX "WebhookDelivery_due_idx" ON "WebhookDelivery"("nextAt") WHERE "deliveredAt" IS NULL AND "failedAt" IS NULL;
-- one waiting event per application, kind, org and person: a burst of changes is one event with the final state
CREATE UNIQUE INDEX "WebhookDelivery_waiting_key" ON "WebhookDelivery"
    ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL;

-- Queues one event, if the application listens. A waiting one is refreshed: new id (the state changed), sent now.
CREATE FUNCTION aegis_webhook(app UUID, kind TEXT, org UUID, usr UUID) RETURNS void AS $$
  INSERT INTO "WebhookDelivery" ("applicationId", "type", "orgId", "userId")
  SELECT app, kind, org, usr WHERE EXISTS (SELECT 1 FROM "WebhookEndpoint" e WHERE e."applicationId" = app)
  ON CONFLICT ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL
  DO UPDATE SET "messageId" = gen_random_uuid(), "nextAt" = timezone('utc', now()), "attempts" = 0;
$$ LANGUAGE sql;

-- access to one application given, taken or suspended. When the org or its use of the app is gone too, that event tells it.
CREATE FUNCTION aegis_wh_access() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(r."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgMember" m
    WHERE m."id" = r."orgMemberId"
      AND EXISTS (SELECT 1 FROM "OrgApplication" o WHERE o."orgId" = r."orgId" AND o."applicationId" = r."applicationId");
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "AppAccess_webhook" AFTER INSERT OR DELETE OR UPDATE OF "suspendedAt" ON "AppAccess"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_access();

CREATE FUNCTION aegis_wh_access_role() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(a."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "AppAccess" a JOIN "OrgMember" m ON m."id" = a."orgMemberId" WHERE a."id" = r."appAccessId";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "AppAccessRole_webhook" AFTER INSERT OR DELETE ON "AppAccessRole"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_access_role();

-- applications know roles by name
CREATE FUNCTION aegis_wh_role() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(a."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "AppAccessRole" ar JOIN "AppAccess" a ON a."id" = ar."appAccessId" JOIN "OrgMember" m ON m."id" = a."orgMemberId"
    WHERE ar."roleId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Role_webhook" AFTER UPDATE OF "name" ON "Role"
  FOR EACH ROW WHEN (OLD."name" IS DISTINCT FROM NEW."name") EXECUTE FUNCTION aegis_wh_role();

-- BEFORE a delete: the access rows are still there. An org being deleted tells it once, not once per person.
CREATE FUNCTION aegis_wh_member() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(a."applicationId", 'member.updated', r."orgId", r."userId")
    FROM "AppAccess" a WHERE a."orgMemberId" = r."id" AND EXISTS (SELECT 1 FROM "Organization" o WHERE o."id" = r."orgId");
  RETURN r;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgMember_webhook_status" AFTER UPDATE OF "status" ON "OrgMember"
  FOR EACH ROW WHEN (OLD."status" IS DISTINCT FROM NEW."status") EXECUTE FUNCTION aegis_wh_member();
CREATE TRIGGER "OrgMember_webhook_delete" BEFORE DELETE ON "OrgMember"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_member();

CREATE FUNCTION aegis_wh_user() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(a."applicationId", 'member.updated', m."orgId", m."userId")
    FROM "OrgMember" m JOIN "AppAccess" a ON a."orgMemberId" = m."id" WHERE m."userId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "User_webhook" AFTER UPDATE OF "status" ON "User"
  FOR EACH ROW WHEN (OLD."status" IS DISTINCT FROM NEW."status") EXECUTE FUNCTION aegis_wh_user();

CREATE FUNCTION aegis_wh_org() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(o."applicationId", 'org.updated', NEW."id", NULL) FROM "OrgApplication" o WHERE o."orgId" = NEW."id";
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Organization_webhook" AFTER UPDATE OF "status", "name" ON "Organization"
  FOR EACH ROW WHEN (OLD."status" IS DISTINCT FROM NEW."status" OR OLD."name" IS DISTINCT FROM NEW."name")
  EXECUTE FUNCTION aegis_wh_org();

CREATE FUNCTION aegis_wh_org_app() RETURNS trigger AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  PERFORM aegis_webhook(r."applicationId", 'org.updated', r."orgId", NULL);
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "OrgApplication_webhook" AFTER INSERT OR DELETE OR UPDATE OF "suspendedAt" ON "OrgApplication"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_org_app();
