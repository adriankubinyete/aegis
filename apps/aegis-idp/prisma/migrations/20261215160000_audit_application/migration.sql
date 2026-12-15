-- The application an audit event is about, so an app's own audit is one indexed query (no guessing from targets).
ALTER TABLE "AuditEvent" ADD COLUMN "applicationId" UUID;
CREATE INDEX "AuditEvent_applicationId_at_idx" ON "AuditEvent"("applicationId", "at");

-- Past events, where the app can be told: the target is the app, a role or a permission of it, or the metadata names it.
UPDATE "AuditEvent" SET "applicationId" = "targetId"::uuid
WHERE "targetType" = 'application' AND "targetId" ~ '^[0-9a-fA-F-]{36}$';

UPDATE "AuditEvent" e SET "applicationId" = r."applicationId"
FROM "Role" r
WHERE e."applicationId" IS NULL AND e."targetType" = 'role' AND e."targetId" = r."id"::text;

UPDATE "AuditEvent" e SET "applicationId" = p."applicationId"
FROM "Permission" p
WHERE e."applicationId" IS NULL AND e."targetType" = 'permission' AND e."targetId" = p."id"::text;

UPDATE "AuditEvent" SET "applicationId" = ("metadata"->>'applicationId')::uuid
WHERE "applicationId" IS NULL AND ("metadata"->>'applicationId') ~ '^[0-9a-fA-F-]{36}$';
