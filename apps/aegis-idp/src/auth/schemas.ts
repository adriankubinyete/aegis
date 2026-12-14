import { z } from "zod";
import { uuid } from "../common/schemas";

/** Only same-origin relative paths: blocks open redirects through return_to. */
export const returnTo = z.string().max(4000).refine((v) => v.startsWith("/") && !v.startsWith("//") && !v.includes("\\"), "invalid return_to");
export const loginQuery = z.object({ return_to: returnTo.optional() });
export const loginForm = z.object({ email: z.string().max(254), password: z.string().min(1).max(256), return_to: returnTo.optional(), _csrf: z.string().optional() });
export const sessionBody = z.object({ email: z.string().max(254), password: z.string().min(1).max(256) });
export const sessionDto = z.object({
  userId: uuid, email: z.string(), name: z.string(), csrfToken: z.string(),
  mfa: z.object({
    required: z.boolean().describe("the user is a platform member: every management route needs a passkey session"),
    satisfied: z.boolean().describe("this session was authenticated with a passkey (amr contains hwk)"),
    passkeys: z.number().int().describe("number of registered passkeys"),
  }),
});
