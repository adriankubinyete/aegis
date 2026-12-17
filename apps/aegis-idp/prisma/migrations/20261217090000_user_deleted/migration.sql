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
