import { z } from "zod";

/** `<app-slug>:<resource>:<action>` segment. */
export const segment = z
  .string()
  .regex(/^[a-z][a-z0-9_-]*$/, "must match ^[a-z][a-z0-9_-]*$")
  .max(64);
/** Permission resource: segments joined by dots for sub-resources (`panel`, `panel.alerts`). Never a colon: the key stays 3 parts. */
export const resourcePath = z
  .string()
  .regex(/^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)*$/, "must be segments ^[a-z][a-z0-9_-]*$ joined by dots")
  .max(128);
export const uuid = z.string().uuid();
export const idParam = z.object({ id: uuid });
export const email = z
  .string()
  .email()
  .max(254)
  .transform((v) => v.toLowerCase());
export const page = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });
/** the name of an access group (Suporte, Comercial) */
export const groupName = z.string().trim().min(1).max(60);
export const okSchema = z.object({ ok: z.literal(true) });
export const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string(), requestId: z.string().optional() }) });
/** A browser step finished: where to go next, and a fresh CSRF token. */
export const redirectDto = z.object({ redirect: z.string(), csrfToken: z.string() });
/** browsers drop tabs and line breaks from a URL: "/<tab>/evil.example" is "//evil.example" for them */
const hasControl = (v: string) => [...v].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);
/** Only same-origin relative paths: blocks open redirects through return_to. */
export const returnTo = z
  .string()
  .max(4000)
  .refine((v) => v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") && !hasControl(v), "invalid return_to");
