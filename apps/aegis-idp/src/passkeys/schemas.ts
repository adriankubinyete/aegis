import { z } from "zod";
import { returnTo, uuid } from "../common/schemas";

/** a real one has a few KB, more with the certificates of a security key; the inner fields have no limit of their own */
const CREDENTIAL_MAX = 32 * 1024;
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
  .passthrough()
  .refine((v) => JSON.stringify(v).length <= CREDENTIAL_MAX, "too large");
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
export const registerBody = z.object({ response: credentialJson, label });
export const renameBody = z.object({ label });
export const passkeyDto = z.object({
  id: uuid,
  label: z.string(),
  deviceType: z.string().describe("singleDevice | multiDevice (synced)"),
  backedUp: z.boolean(),
  createdAt: z.date(),
  lastUsedAt: z.date().nullable(),
});
