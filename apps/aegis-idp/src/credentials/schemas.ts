import { z } from "zod";
import { email, returnTo } from "../common/schemas";

/** `email`: only the inbox gets the link. `link`: it comes back in the answer, to hand over. */
export const delivery = z.enum(["email", "link"]);
const token = z.string().min(20).max(200);
export const forgotQuery = z.object({ return_to: returnTo.optional(), app: z.string().max(64).optional() });
export const forgotBody = z.object({
  email,
  app: z.string().max(64).optional().describe("client id of the application the person came from: for the look of the mail"),
});
export const previewLinkBody = z.object({ token });
export const previewLinkResponse = z.object({
  email: z.string(),
  name: z.string(),
  kind: z.enum(["activate", "reset"]).describe("activate: the account has no password yet"),
});
export const redeemBody = z.object({ token, password: z.string().min(12).max(256) });
