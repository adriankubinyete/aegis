-- Back-channel logout: where an application hears that a session ended, sent through the webhook outbox.
ALTER TABLE "Application" ADD COLUMN "backchannelLogoutUri" TEXT;
ALTER TABLE "WebhookDelivery" ADD COLUMN "sid" UUID;
CREATE INDEX "RefreshFamily_sid_idx" ON "RefreshFamily"("sid");

-- an event with a sid is a logout notice: one waiting per application and session, apart from the webhooks' own rule
DROP INDEX "WebhookDelivery_waiting_key";
CREATE UNIQUE INDEX "WebhookDelivery_waiting_key" ON "WebhookDelivery"
    ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL AND "sid" IS NULL;
CREATE UNIQUE INDEX "WebhookDelivery_logout_key" ON "WebhookDelivery"("applicationId", "sid")
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL AND "sid" IS NOT NULL;

-- the same function, with the condition of the new index
CREATE OR REPLACE FUNCTION aegis_webhook(app UUID, kind TEXT, org UUID, usr UUID) RETURNS void AS $$
  INSERT INTO "WebhookDelivery" ("applicationId", "type", "orgId", "userId")
  SELECT app, kind, org, usr WHERE EXISTS (SELECT 1 FROM "WebhookEndpoint" e WHERE e."applicationId" = app)
  ON CONFLICT ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL AND "sid" IS NULL
  DO UPDATE SET "messageId" = gen_random_uuid(), "createdAt" = timezone('utc', now()), "nextAt" = timezone('utc', now()), "attempts" = 0;
$$ LANGUAGE sql;
