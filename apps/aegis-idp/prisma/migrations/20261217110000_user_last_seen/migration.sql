-- When the person last used Aegis (a sign-in, or an application getting tokens for them), to find the accounts nobody uses.
ALTER TABLE "User" ADD COLUMN "lastSeenAt" TIMESTAMP(3);
UPDATE "User" u SET "lastSeenAt" = e."at"
FROM (SELECT "actorId", max("at") AS "at" FROM "AuditEvent" WHERE "action" IN ('auth.login', 'oidc.authorize') GROUP BY "actorId") e
WHERE e."actorId" = u."id";
