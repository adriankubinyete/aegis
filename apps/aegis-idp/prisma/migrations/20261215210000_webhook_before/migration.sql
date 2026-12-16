-- A refreshed event takes the time of the new change: user.signed_out says which sessions it is about (those from before it),
-- so a late one cannot end the session of someone who already signed in again.
CREATE OR REPLACE FUNCTION aegis_webhook(app UUID, kind TEXT, org UUID, usr UUID) RETURNS void AS $$
  INSERT INTO "WebhookDelivery" ("applicationId", "type", "orgId", "userId")
  SELECT app, kind, org, usr WHERE EXISTS (SELECT 1 FROM "WebhookEndpoint" e WHERE e."applicationId" = app)
  ON CONFLICT ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL
  DO UPDATE SET "messageId" = gen_random_uuid(), "createdAt" = timezone('utc', now()), "nextAt" = timezone('utc', now()), "attempts" = 0;
$$ LANGUAGE sql;
