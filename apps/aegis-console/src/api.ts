import type { paths } from "@aegis/contracts";
import createClient, { type Middleware } from "openapi-fetch";
import { CONFIG } from "./config";
import { requestProblem } from "./request-check";
import { sessionWorks, toLogin } from "./session";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly requestId?: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

// Response body type of a path+method for the first 2xx JSON response.
type Body<T> = T extends { responses: infer R }
  ? R extends Record<number, unknown>
    ? { [K in keyof R]: K extends 200 | 201 ? (R[K] extends { content: { "application/json": infer B } } ? B : never) : never }[keyof R]
    : never
  : never;
export type Res<P extends keyof paths, M extends keyof paths[P]> = Body<paths[P][M]>;

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
let csrf: string | null = null;

const mw: Middleware = {
  async onRequest({ request }) {
    if (UNSAFE.has(request.method)) {
      if (!csrf) {
        const s = await client.GET("/admin/session");
        if (s.data) csrf = s.data.csrfToken;
      }
      if (csrf) request.headers.set("x-csrf-token", csrf);
    }
    return request;
  },
  async onResponse({ request, response }) {
    if (response.ok) sessionWorks();
    if (response.status === 401) {
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
      const code = (body as { error?: { code?: string } } | null)?.error?.code;
      // on the way to the sign-in pages there is no answer: an error would flash until the browser changes page
      if (await toLogin(code === "mfa_required")) await new Promise<never>(() => {});
    } else if (response.status === 403 && UNSAFE.has(request.method)) {
      csrf = null; // refetched lazily on the next unsafe call (may just be a stale token)
    }
    return response;
  },
};

/**
 * Checks the request against the API's schema before it goes out (and before the CSRF token is fetched): a request the
 * API would refuse never leaves; the page gets the same error shape, with the problem in Portuguese.
 */
const check: Middleware = {
  async onRequest({ request, schemaPath, params }) {
    const json = request.headers.get("content-type")?.includes("application/json");
    const body: unknown = json
      ? await request
          .clone()
          .json()
          .catch(() => undefined)
      : undefined;
    const problem = requestProblem(request.method, schemaPath, params.query, body);
    if (!problem) return;
    const error = { code: "invalid_input", message: problem };
    return new Response(JSON.stringify({ error }), { status: 400, headers: { "content-type": "application/json" } });
  },
};

export const client = createClient<paths>({ baseUrl: CONFIG.api, credentials: "include" });
client.use(check, mw);

/** Unwraps an openapi-fetch result; throws ApiError for error responses. */
export async function unwrap<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await p;
  if (error !== undefined || !response.ok) {
    const e = (error as { error?: { code?: string; message?: string; requestId?: string; details?: unknown } } | undefined)?.error;
    throw new ApiError(e?.message ?? `HTTP ${response.status}`, e?.code ?? "unknown", response.status, e?.requestId, e?.details);
  }
  return data as T;
}
