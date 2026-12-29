-- the picture's public address, for the applications: random (one per row, the existing ones too), and new with each picture
ALTER TABLE "UserAvatar" ADD COLUMN "key" UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX "UserAvatar_key_key" ON "UserAvatar"("key");
