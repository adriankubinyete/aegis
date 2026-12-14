-- At most one active (signing) key at a time; rotation retires the old one in the same transaction.
CREATE UNIQUE INDEX "SigningKey_single_active" ON "SigningKey"((1)) WHERE "retiredAt" IS NULL;
