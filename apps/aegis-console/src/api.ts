import type { paths } from "@aegis/contracts";
import createClient, { type Middleware } from "openapi-fetch";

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

function toLogin(path: string) {
  window.location.assign(`${path}?return_to=${encodeURIComponent(location.pathname + location.search + location.hash)}`);
}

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
    if (response.status === 401) {
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
      const code = (body as { error?: { code?: string } } | null)?.error?.code;
      toLogin(code === "mfa_required" ? "/login/stepup" : "/login");
    } else if (response.status === 403 && UNSAFE.has(request.method)) {
      csrf = null; // refetched lazily on the next unsafe call (may just be a stale token)
    }
    return response;
  },
};

export const client = createClient<paths>({ baseUrl: "" });
client.use(mw);

/** Unwraps an openapi-fetch result; throws ApiError for error responses. */
export async function unwrap<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await p;
  if (error !== undefined || !response.ok) {
    const e = (error as { error?: { code?: string; message?: string; requestId?: string; details?: unknown } } | undefined)?.error;
    throw new ApiError(e?.message ?? `HTTP ${response.status}`, e?.code ?? "unknown", response.status, e?.requestId, e?.details);
  }
  return data as T;
}

export interface Ready {
  status: string;
  checks: Record<string, { ok: boolean; ms: number; error?: string }>;
}
// /readyz is not in the OpenAPI spec; 503 still carries a JSON body.
export async function readyz(): Promise<Ready> {
  const r = await fetch("/readyz", { headers: { accept: "application/json" } });
  return (await r.json()) as Ready;
}
