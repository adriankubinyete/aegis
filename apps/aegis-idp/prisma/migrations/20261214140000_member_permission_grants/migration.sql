-- CreateTable
CREATE TABLE "AppAccessPermission" (
    "appAccessId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppAccessPermission_pkey" PRIMARY KEY ("appAccessId","permissionId")
);

-- AddForeignKey
ALTER TABLE "AppAccessPermission" ADD CONSTRAINT "AppAccessPermission_appAccessId_applicationId_fkey" FOREIGN KEY ("appAccessId", "applicationId") REFERENCES "AppAccess"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppAccessPermission" ADD CONSTRAINT "AppAccessPermission_permissionId_applicationId_fkey" FOREIGN KEY ("permissionId", "applicationId") REFERENCES "Permission"("id", "applicationId") ON DELETE CASCADE ON UPDATE CASCADE;

