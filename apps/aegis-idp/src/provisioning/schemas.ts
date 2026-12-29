import { z } from "zod";
import { pageQuery } from "../common/paging";
import { email, segment, uuid } from "../common/schemas";
import { delivery } from "../credentials";

export const orgView = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  external_ref: z.string().nullable(),
  active: z.boolean().describe("false: your application closed this org for itself; other applications are not affected"),
  blocked: z.boolean().describe("suspended in Aegis: nobody signs in"),
  created_by_app: z.boolean(),
});
export const memberView = z.object({
  user_id: uuid.describe("the `sub` of this person's tokens"),
  email: z.string(),
  name: z.string(),
  picture: z.string().nullable().describe("address of the person's picture, new when it changes; null = none"),
  roles: z.array(z.string()).describe("always empty for an `INTEGRATED` application"),
  active: z.boolean().describe("false: your application suspended this person for itself"),
  blocked: z.boolean().describe("the account or the membership is suspended in Aegis"),
  activated: z.boolean().describe("false: the person has not chosen a password yet"),
});
export const pageIn = pageQuery;
export const pageOut = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), next_cursor: z.string().nullable(), total: z.number().int() });

const name = z.string().trim().min(1).max(120);
const roles = z
  .array(z.string().min(1).max(64))
  .max(50)
  .describe("role names of your application; none is access without a role. Ignored for an `INTEGRATED` application");
export const externalRef = z.string().trim().min(1).max(200);
const something = (b: object) => Object.values(b).some((v) => v !== undefined);

export const orgsQuery = pageQuery.extend({ external_ref: externalRef.optional() });
export const createOrgBody = z.object({
  name,
  slug: segment.optional().describe("made from the name when omitted"),
  external_ref: externalRef,
});
export const updateOrgBody = z
  .object({ name: name.optional(), active: z.boolean().optional() })
  .strict()
  .refine(something, "nothing to change");
export const addMemberBody = z.object({ email, name, roles: roles.default([]), delivery: delivery.default("email") });
export const updateMemberBody = z
  .object({ roles: roles.optional(), active: z.boolean().optional() })
  .strict()
  .refine(something, "nothing to change");
export const linkBody = z.object({ delivery: delivery.default("email") });
export const orgParams = z.object({ id: uuid });
export const memberParams = z.object({ id: uuid, userId: uuid });
export const inviteParams = z.object({ id: uuid, invitationId: uuid });

const sent = {
  emailed: z.boolean().describe("true: Aegis emailed the link"),
  link: z.string().nullable().describe("shown once, to send yourself; null when it was emailed or none was made"),
};
export const linkOut = z.object(sent);
export const addMemberOut = z.object({
  status: z.enum(["created", "invited", "member"]),
  user_id: uuid.nullable().describe("null while `invited`: it arrives as `sub` when the person signs in"),
  invitation_id: uuid.nullable(),
  roles: z.array(z.string()).nullable().describe("the person's roles now; null while `invited`"),
  ...sent,
});
