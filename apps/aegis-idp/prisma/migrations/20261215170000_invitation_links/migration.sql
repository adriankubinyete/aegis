-- An invitation can be sent or copied again: each time makes one more link. Using one closes the invitation.
CREATE TABLE "InvitationLink" (
    "id" UUID NOT NULL,
    "invitationId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "emailed" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitationLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InvitationLink_tokenHash_key" ON "InvitationLink"("tokenHash");
CREATE INDEX "InvitationLink_invitationId_idx" ON "InvitationLink"("invitationId");
ALTER TABLE "InvitationLink" ADD CONSTRAINT "InvitationLink_invitationId_fkey"
    FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Links already out keep working. Whoever invited could see them, so they prove nothing about the email.
INSERT INTO "InvitationLink" ("id", "invitationId", "tokenHash", "emailed", "expiresAt", "createdAt")
SELECT gen_random_uuid(), "id", "tokenHash", false, "expiresAt", "createdAt" FROM "Invitation";
ALTER TABLE "Invitation" DROP COLUMN "tokenHash";
