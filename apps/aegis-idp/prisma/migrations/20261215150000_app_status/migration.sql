-- AlterTable: a suspended app (thought compromised) gets no sign-ins and no tokens until unsuspended
ALTER TABLE "Application" ADD COLUMN "status" "Status" NOT NULL DEFAULT 'ACTIVE';
