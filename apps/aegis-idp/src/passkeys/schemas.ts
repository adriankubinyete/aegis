import { z } from "zod";
import { returnTo, uuid } from "../common/schemas";

/** PublicKeyCredential.toJSON() output; SimpleWebAuthn checks the inner structure. */
const credentialJson = z
  .object({
    id: z.string().max(1024),
    rawId: z.string().max(1024),
    type: z.literal("public-key"),
    response: z.object({}).passthrough(),
    clientExtensionResults: z.object({}).passthrough().default({}),
    authenticatorAttachment: z.string().max(32).optional(),
  })
  .passthrough();
const label = z.string().trim().min(1).max(64);

export const optionsJson = z
  .object({})
  .passthrough()
  .describe("WebAuthn options JSON: pass to PublicKeyCredential.parseCreationOptionsFromJSON / parseRequestOptionsFromJSON");
export const loginVerifyBody = z.object({ response: credentialJson, return_to: returnTo.optional() });
export const stepupOptions = z.object({
  mode: z
    .enum(["register", "authenticate"])
    .describe("register: the user has no passkey yet and enrolls one; authenticate: confirm with an existing passkey"),
  options: optionsJson,
});
export const stepupVerifyBody = z.object({ response: credentialJson, label: label.optional(), return_to: returnTo.optional() });
export const redirectDto = z.object({ redirect: z.string(), csrfToken: z.string() });
export const registerBody = z.object({ response: credentialJson, label });
export const renameBody = z.object({ label });
export const stepupQuery = z.object({ return_to: returnTo.optional() });
export const passkeyDto = z.object({
  id: uuid,
  label: z.string(),
  deviceType: z.string().describe("singleDevice | multiDevice (synced)"),
  backedUp: z.boolean(),
  createdAt: z.date(),
  lastUsedAt: z.date().nullable(),
});
