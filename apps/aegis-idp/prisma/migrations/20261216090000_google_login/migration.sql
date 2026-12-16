-- Sign-in with Google. Each application may hide the button; one Google account per person.
ALTER TABLE "Application" ADD COLUMN "googleLogin" BOOLEAN NOT NULL DEFAULT true;
DROP INDEX "FederatedIdentity_userId_idx";
CREATE UNIQUE INDEX "FederatedIdentity_userId_provider_key" ON "FederatedIdentity"("userId", "provider");
-- what Google answered, while the person proves with the password that the Aegis account is theirs
ALTER TABLE "FederationFlow" DROP COLUMN "inviteTokenHash";
ALTER TABLE "FederationFlow" ADD COLUMN "subject" TEXT, ADD COLUMN "email" TEXT, ADD COLUMN "authoritative" BOOLEAN NOT NULL DEFAULT false;
