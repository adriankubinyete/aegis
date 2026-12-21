import { z } from "zod";

/** The uniform error body returned by every non-OAuth route. */
export const errorBody = z
  .object({
    error: z.object({
      code: z.string().meta({ examples: ["forbidden"] }),
      message: z.string(),
      details: z.unknown().optional().describe("validation issues: [{ path, message }]"),
      requestId: z.string().describe("echo of x-request-id, quote it in support requests"),
    }),
  })
  .meta({
    id: "ErrorResponse",
    examples: [{ error: { code: "forbidden", message: "Forbidden", requestId: "9d1c0a52-2f64-4b7e-8a0e-5f3a0f7f3b11" } }],
  });

const STD: Record<number, string> = {
  400: "Validation failed (malformed params, query or body). `error.details` lists `{ path, message }` per field.",
  401: "No valid session: the `__Host-aegis_sid` cookie is missing, expired or revoked.",
  403: "Authenticated but not allowed: a delegation rule denied the action (see the API introduction), or the `x-csrf-token` header is missing/invalid on an unsafe method.",
  404: "The resource does not exist, or belongs to another organization (existence is never revealed across tenants).",
  409: "Conflict with current state: duplicate slug/name, last-owner protection, cannot suspend yourself, and similar.",
  422: "Well-formed request that violates a domain rule, e.g. a role or permission of another application.",
  429: "Rate limit exceeded (per instance, per client IP).",
  502: "A service outside Aegis (a webhook) did not answer in time or refused.",
};

const APP_STD: Record<number, string> = {
  401: "No valid application token: missing, expired, not for `/v1`, or the application is suspended or has provisioning off.",
  403: "The application may not do this to this organization.",
  404: "It does not exist, or your application does not manage it (the answer is the same).",
  429: "Rate limit exceeded (per application).",
};

export type Meta = {
  tag: string;
  summary: string;
  description: string;
  /** who may call it */ who: string;
  effects?: string;
  audit?: string;
  /** extra status codes this route can return besides the automatic ones */ errors?: number[];
  /** default "session" (cookie + CSRF); "app": an application's bearer token; "none" for public endpoints */ auth?:
    | "session"
    | "app"
    | "none";
  hide?: boolean;
};
export type Parts = { params?: z.ZodType; body?: z.ZodType; querystring?: z.ZodType; response?: Record<number, z.ZodType> };

/** Builds the route `schema`: docs text, security, and the full error-response set. Used by every documented route.
 *  Types of params/body/querystring/response are preserved so handlers stay typed. */
/** Status codes a route documents: its own extras, 400 when it validates input, 401/403 when it needs a session. */
function errorCodes(m: Meta, parts: Parts) {
  const codes = new Set<number>(m.errors ?? []);
  if (parts.params || parts.body || parts.querystring) codes.add(400);
  if ((m.auth ?? "session") !== "none") {
    codes.add(401);
    codes.add(403);
  }
  return codes;
}

export function op<P extends Parts = Record<never, never>>(m: Meta, parts: P = {} as P) {
  const auth = m.auth ?? "session";
  const codes = errorCodes(m, parts);
  const response: Record<number, z.ZodType> = { ...(parts.response ?? {}) };
  const std: Record<number, string> = auth === "app" ? { ...STD, ...APP_STD } : STD;
  for (const c of [...codes].sort()) if (!response[c]) response[c] = errorBody.describe(std[c] ?? "Error");
  const description = [
    m.description,
    `**Who may call:** ${m.who}`,
    m.effects && `**Side effects:** ${m.effects}`,
    m.audit && `**Audit event:** \`${m.audit}\``,
    `**Errors:** ${
      [...codes]
        .sort()
        .map((c) => `\`${c}\``)
        .join(", ") || "none"
    }; all use the uniform error body (\`ErrorResponse\`).`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    tags: [m.tag],
    summary: m.summary,
    description,
    hide: m.hide,
    ...(auth === "session" ? { security: [{ cookieAuth: [], csrfHeader: [] }] } : {}),
    ...(auth === "app" ? { security: [{ appToken: [] }] } : {}),
    ...(parts.params ? { params: parts.params } : {}),
    ...(parts.body ? { body: parts.body } : {}),
    ...(parts.querystring ? { querystring: parts.querystring } : {}),
    response,
  } as { tags: string[]; summary: string; description: string; hide?: boolean; security?: { [k: string]: string[] }[] } & Pick<
    P,
    Extract<keyof P, "params" | "body" | "querystring">
  > & { response: NonNullable<P["response"]> };
}

export const ex = <T extends z.ZodType>(schema: T, example: unknown) => schema.meta({ examples: [example] });
export const EX = { uuid: "0b6f1c8e-6c36-4f43-9f5c-3d2a6f1a7b10", uuid2: "7a9a2f5e-1d1b-45c0-a1c4-5b9f0c3e8d21" };
