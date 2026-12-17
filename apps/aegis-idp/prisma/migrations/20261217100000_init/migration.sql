-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PrincipalKind" AS ENUM ('HUMAN', 'SERVICE');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "OrgKind" AS ENUM ('PLATFORM', 'CLIENT');

-- CreateEnum
CREATE TYPE "OrgRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "kind" "PrincipalKind" NOT NULL DEFAULT 'HUMAN',
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emailVerifiedAt" TIMESTAMP(3),
    "createdByAppId" UUID,
    "avatarUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordCredential" (
    "userId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordCredential_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "OrgKind" NOT NULL DEFAULT 'CLIENT',
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "requireMfa" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "iconUpdatedAt" TIMESTAMP(3),
    "createdByAppId" UUID,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrgMember" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "orgRole" "OrgRole" NOT NULL DEFAULT 'MEMBER',
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAppId" UUID,

    CONSTRAINT "OrgMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientSecretHash" TEXT,
    "redirectUris" TEXT[],
    "postLogoutRedirectUris" TEXT[],
    "requireMfa" BOOLEAN NOT NULL DEFAULT false,
    "provisioning" BOOLEAN NOT NULL DEFAULT false,
    "system" BOOLEAN NOT NULL DEFAULT false,
    "brandColor" TEXT,
    "googleLogin" BOOLEAN NOT NULL DEFAULT true,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "iconUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppIcon" (
    "applicationId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "AppIcon_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
CREATE TABLE "OrgIcon" (
    "orgId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "OrgIcon_pkey" PRIMARY KEY ("orgId")
);

-- CreateTable
CREATE TABLE "UserAvatar" (
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "OrgApplication" (
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "managed" BOOLEAN NOT NULL DEFAULT false,
    "externalRef" TEXT,
    "suspendedAt" TIMESTAMP(3),

    CONSTRAINT "OrgApplication_pkey" PRIMARY KEY ("orgId","applicationId")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "delegable" BOOLEAN NOT NULL DEFAULT false,
    "systemKey" TEXT,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "resource" TEXT NOT NULL,
    "action" TEXT NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "AppAccess" (
    "id" UUID NOT NULL,
    "orgMemberId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "suspendedAt" TIMESTAMP(3),

    CONSTRAINT "AppAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppAccessRole" (
    "appAccessId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,

    CONSTRAINT "AppAccessRole_pkey" PRIMARY KEY ("appAccessId","roleId")
);

-- CreateTable
CREATE TABLE "AppAccessPermission" (
    "appAccessId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppAccessPermission_pkey" PRIMARY KEY ("appAccessId","permissionId")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "orgRole" "OrgRole" NOT NULL DEFAULT 'MEMBER',
    "roleIds" UUID[],
    "invitedById" UUID,
    "applicationId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvitationLink" (
    "id" UUID NOT NULL,
    "invitationId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "emailed" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitationLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEndpoint" (
    "applicationId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "previousSecret" TEXT,
    "previousUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT timezone('utc', now()),

    CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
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

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" UUID,
    "orgId" UUID,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "requestId" TEXT,
    "applicationId" UUID,
    "actorAppId" UUID,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "key" TEXT NOT NULL,
    "failures" INTEGER NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "amr" TEXT[],
    "authTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SigningKey" (
    "kid" TEXT NOT NULL,
    "alg" TEXT NOT NULL DEFAULT 'RS256',
    "publicJwk" JSONB NOT NULL,
    "privateJwkEnc" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMP(3),
    "notAfter" TIMESTAMP(3),

    CONSTRAINT "SigningKey_pkey" PRIMARY KEY ("kid")
);

-- CreateTable
CREATE TABLE "RefreshFamily" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "sid" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "amr" TEXT[],
    "authTime" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "RefreshFamily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthCode" (
    "codeHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "sid" UUID NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "nonce" TEXT,
    "codeChallenge" TEXT NOT NULL,
    "amr" TEXT[],
    "authTime" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "familyId" UUID,

    CONSTRAINT "AuthCode_pkey" PRIMARY KEY ("codeHash")
);

-- CreateTable
CREATE TABLE "PasskeyCredential" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "credentialId" TEXT NOT NULL,
    "publicKey" BYTEA NOT NULL,
    "counter" BIGINT NOT NULL DEFAULT 0,
    "transports" TEXT[],
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "PasskeyCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebauthnChallenge" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "userId" UUID,
    "sessionId" UUID,
    "tokenId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "WebauthnChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OneTimeToken" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OneTimeToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryCode" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryRequest" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "requestedById" UUID,
    "via" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completeHash" TEXT NOT NULL,
    "cancelHash" TEXT NOT NULL,
    "activateAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FederatedIdentity" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FederatedIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FederationFlow" (
    "id" UUID NOT NULL,
    "stateHash" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "verifier" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "subject" TEXT,
    "email" TEXT,
    "authoritative" BOOLEAN NOT NULL DEFAULT false,
    "linkUserId" UUID,
    "returnTo" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "FederationFlow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TotpCredential" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "secretEnc" TEXT NOT NULL,
    "sessionId" UUID,
    "confirmedAt" TIMESTAMP(3),
    "lastStep" INTEGER,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "TotpCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "OrgMember_orgId_userId_key" ON "OrgMember"("orgId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrgMember_id_orgId_key" ON "OrgMember"("id", "orgId");

-- CreateIndex
CREATE UNIQUE INDEX "Application_slug_key" ON "Application"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Application_clientId_key" ON "Application"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "OrgApplication_applicationId_externalRef_key" ON "OrgApplication"("applicationId", "externalRef");

-- CreateIndex
CREATE UNIQUE INDEX "Role_applicationId_name_key" ON "Role"("applicationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Role_applicationId_systemKey_key" ON "Role"("applicationId", "systemKey");

-- CreateIndex
CREATE UNIQUE INDEX "Role_id_applicationId_key" ON "Role"("id", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_applicationId_resource_action_key" ON "Permission"("applicationId", "resource", "action");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_id_applicationId_key" ON "Permission"("id", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "AppAccess_orgMemberId_applicationId_key" ON "AppAccess"("orgMemberId", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "AppAccess_id_applicationId_key" ON "AppAccess"("id", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "InvitationLink_tokenHash_key" ON "InvitationLink"("tokenHash");

-- CreateIndex
CREATE INDEX "InvitationLink_invitationId_idx" ON "InvitationLink"("invitationId");

-- CreateIndex
CREATE INDEX "WebhookDelivery_applicationId_createdAt_idx" ON "WebhookDelivery"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_at_idx" ON "AuditEvent"("at");

-- CreateIndex
CREATE INDEX "AuditEvent_orgId_at_idx" ON "AuditEvent"("orgId", "at");

-- CreateIndex
CREATE INDEX "AuditEvent_applicationId_at_idx" ON "AuditEvent"("applicationId", "at");

-- CreateIndex
CREATE INDEX "LoginAttempt_at_idx" ON "LoginAttempt"("at");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "RefreshFamily_userId_idx" ON "RefreshFamily"("userId");

-- CreateIndex
CREATE INDEX "RefreshFamily_orgId_idx" ON "RefreshFamily"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_familyId_idx" ON "RefreshToken"("familyId");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "AuthCode_expiresAt_idx" ON "AuthCode"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasskeyCredential_credentialId_key" ON "PasskeyCredential"("credentialId");

-- CreateIndex
CREATE INDEX "PasskeyCredential_userId_idx" ON "PasskeyCredential"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WebauthnChallenge_challenge_key" ON "WebauthnChallenge"("challenge");

-- CreateIndex
CREATE INDEX "WebauthnChallenge_expiresAt_idx" ON "WebauthnChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "OneTimeToken_tokenHash_key" ON "OneTimeToken"("tokenHash");

-- CreateIndex
CREATE INDEX "OneTimeToken_userId_kind_idx" ON "OneTimeToken"("userId", "kind");

-- CreateIndex
CREATE INDEX "RecoveryCode_userId_idx" ON "RecoveryCode"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryRequest_completeHash_key" ON "RecoveryRequest"("completeHash");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryRequest_cancelHash_key" ON "RecoveryRequest"("cancelHash");

-- CreateIndex
CREATE INDEX "RecoveryRequest_userId_idx" ON "RecoveryRequest"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FederatedIdentity_provider_subject_key" ON "FederatedIdentity"("provider", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "FederatedIdentity_userId_provider_key" ON "FederatedIdentity"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "FederationFlow_stateHash_key" ON "FederationFlow"("stateHash");

-- CreateIndex
CREATE UNIQUE INDEX "TotpCredential_userId_key" ON "TotpCredential"("userId");

-- AddForeignKey
ALTER TABLE "PasswordCredential" ADD CONSTRAINT "PasswordCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgMember" ADD CONSTRAINT "OrgMember_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgMember" ADD CONSTRAINT "OrgMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppIcon" ADD CONSTRAINT "AppIcon_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgIcon" ADD CONSTRAINT "OrgIcon_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAvatar" ADD CONSTRAINT "UserAvatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgApplication" ADD CONSTRAINT "OrgApplication_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgApplication" ADD CONSTRAINT "OrgApplication_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Permission" ADD CONSTRAINT "Permission_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_applicationId_fkey" FOREIGN KEY ("roleId", "applicationId") REFERENCES "Role"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_applicationId_fkey" FOREIGN KEY ("permissionId", "applicationId") REFERENCES "Permission"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccess" ADD CONSTRAINT "AppAccess_orgMemberId_orgId_fkey" FOREIGN KEY ("orgMemberId", "orgId") REFERENCES "OrgMember"("id", "orgId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccess" ADD CONSTRAINT "AppAccess_orgId_applicationId_fkey" FOREIGN KEY ("orgId", "applicationId") REFERENCES "OrgApplication"("orgId", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccessRole" ADD CONSTRAINT "AppAccessRole_appAccessId_applicationId_fkey" FOREIGN KEY ("appAccessId", "applicationId") REFERENCES "AppAccess"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccessRole" ADD CONSTRAINT "AppAccessRole_roleId_applicationId_fkey" FOREIGN KEY ("roleId", "applicationId") REFERENCES "Role"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccessPermission" ADD CONSTRAINT "AppAccessPermission_appAccessId_applicationId_fkey" FOREIGN KEY ("appAccessId", "applicationId") REFERENCES "AppAccess"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccessPermission" ADD CONSTRAINT "AppAccessPermission_permissionId_applicationId_fkey" FOREIGN KEY ("permissionId", "applicationId") REFERENCES "Permission"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvitationLink" ADD CONSTRAINT "InvitationLink_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookEndpoint" ADD CONSTRAINT "WebhookEndpoint_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "RefreshFamily"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasskeyCredential" ADD CONSTRAINT "PasskeyCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OneTimeToken" ADD CONSTRAINT "OneTimeToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCode" ADD CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FederatedIdentity" ADD CONSTRAINT "FederatedIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TotpCredential" ADD CONSTRAINT "TotpCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------------------------------
-- What the Prisma schema cannot say: partial indexes, functions and triggers.
-- ---------------------------------------------------------------------------------------------------------------------

-- Exactly one PLATFORM organization.
CREATE UNIQUE INDEX "Organization_single_platform" ON "Organization"("kind") WHERE "kind" = 'PLATFORM';

-- Application.slug is immutable (permission keys are derived from it).
CREATE FUNCTION aegis_slug_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW."slug" IS DISTINCT FROM OLD."slug" THEN
    RAISE EXCEPTION 'Application.slug is immutable';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "Application_slug_immutable" BEFORE UPDATE ON "Application"
  FOR EACH ROW EXECUTE FUNCTION aegis_slug_immutable();

-- At most one active (signing) key at a time; rotation retires the old one in the same transaction.
CREATE UNIQUE INDEX "SigningKey_single_active" ON "SigningKey"((1)) WHERE "retiredAt" IS NULL;

-- Webhooks: triggers fill the outbox in the same transaction as the change.
CREATE INDEX "WebhookDelivery_due_idx" ON "WebhookDelivery"("nextAt") WHERE "deliveredAt" IS NULL AND "failedAt" IS NULL;
-- one waiting event per application, kind, org and person: a burst of changes is one event with the final state
CREATE UNIQUE INDEX "WebhookDelivery_waiting_key" ON "WebhookDelivery"
    ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL;

-- Queues one event, if the application listens. A waiting one is refreshed: new id (the state changed), sent now. It takes
-- the time of the new change: user.signed_out says which sessions it is about (those from before it), so a late one cannot
-- end the session of someone who already signed in again.
CREATE FUNCTION aegis_webhook(app UUID, kind TEXT, org UUID, usr UUID) RETURNS void AS $$
  INSERT INTO "WebhookDelivery" ("applicationId", "type", "orgId", "userId")
  SELECT app, kind, org, usr WHERE EXISTS (SELECT 1 FROM "WebhookEndpoint" e WHERE e."applicationId" = app)
  ON CONFLICT ("applicationId", "type", COALESCE("orgId", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("userId", '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE "claimedAt" IS NULL AND "deliveredAt" IS NULL AND "failedAt" IS NULL
  DO UPDATE SET "messageId" = gen_random_uuid(), "createdAt" = timezone('utc', now()), "nextAt" = timezone('utc', now()), "attempts" = 0;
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

-- Tells the applications a person could use that the account is gone for good, so they can erase what they keep about them.
-- BEFORE the delete: the access rows, which say who to tell, are still there.
CREATE FUNCTION aegis_wh_user_deleted() RETURNS trigger AS $$
BEGIN
  PERFORM aegis_webhook(x."applicationId", 'user.deleted', NULL, OLD."id")
    FROM (SELECT DISTINCT a."applicationId" FROM "AppAccess" a JOIN "OrgMember" m ON m."id" = a."orgMemberId"
          WHERE m."userId" = OLD."id") x;
  RETURN OLD;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "User_webhook_delete" BEFORE DELETE ON "User"
  FOR EACH ROW EXECUTE FUNCTION aegis_wh_user_deleted();
