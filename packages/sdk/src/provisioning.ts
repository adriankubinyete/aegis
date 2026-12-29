/** `/v1`: your server manages the organizations and people of your application. Never use it in a browser. */
export type AppOrg = {
  id: string;
  slug: string;
  name: string;
  external_ref: string | null;
  /** false: you closed it for your application */
  active: boolean;
  /** Aegis suspended it */
  blocked: boolean;
  created_by_app: boolean;
};
export type AppMember = {
  /** the `sub` of this person's tokens */
  user_id: string;
  email: string;
  name: string;
  /** address of the picture: do not store it for long, it changes with the picture */
  picture: string | null;
  roles: string[];
  active: boolean;
  blocked: boolean;
  /** false: no password chosen yet */
  activated: boolean;
};
export type AddedMember = {
  status: "created" | "invited" | "member";
  user_id: string | null;
  invitation_id: string | null;
  roles: string[] | null;
  emailed: boolean;
  /** to send yourself, when it was not emailed */
  link: string | null;
};
type Page<T> = { items: T[]; next_cursor: string | null; total: number };
type Delivery = "email" | "link";
/** `as`: the user who asked, for the audit in Aegis */
type As = { as?: string };

export class AegisApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** `apiUrl`: the address of the API when it is not the issuer's (`https://api.aegis.example.com`) */
export function createProvisioning(cfg: { issuer: string; apiUrl?: string; clientId: string; clientSecret: string }) {
  const issuer = cfg.issuer.replace(/\/$/, "");
  const api = (cfg.apiUrl ?? cfg.issuer).replace(/\/$/, "");
  const basic = Buffer.from(`${encodeURIComponent(cfg.clientId)}:${encodeURIComponent(cfg.clientSecret)}`).toString("base64");
  let token: { value: string; until: number } | null = null;

  async function bearer() {
    if (token && token.until > Date.now()) return token.value;
    const res = await fetch(`${issuer}/token`, {
      method: "POST",
      headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
    });
    const json = await res.json();
    if (!res.ok) throw new AegisApiError(res.status, json.error, json.error_description ?? json.error);
    token = { value: json.access_token, until: Date.now() + (json.expires_in - 30) * 1000 };
    return token.value;
  }
  async function call<T>(method: string, path: string, body?: unknown, as?: string): Promise<T> {
    const res = await fetch(`${api}/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await bearer()}`,
        ...(body ? { "content-type": "application/json" } : {}),
        ...(as ? { "aegis-on-behalf-of": as } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) token = null; // the next call asks for a new one
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new AegisApiError(res.status, json?.error?.code ?? "unknown", json?.error?.message ?? `HTTP ${res.status}`);
    return json as T;
  }
  const query = (q: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
    return p.size ? `?${p}` : "";
  };
  const member = (orgId: string, userId: string) => `/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`;
  const org = (id: string) => `/orgs/${encodeURIComponent(id)}`;

  return {
    orgs: (q: { q?: string; external_ref?: string; cursor?: string; limit?: number } = {}) => call<Page<AppOrg>>("GET", `/orgs${query(q)}`),
    org: (id: string) => call<AppOrg>("GET", org(id)),
    /** safe to repeat: the same `external_ref` gives the same organization */
    createOrg: (o: { name: string; external_ref: string; slug?: string }, { as }: As = {}) => call<AppOrg>("POST", "/orgs", o, as),
    updateOrg: (id: string, o: { name?: string; active?: boolean }, { as }: As = {}) => call<AppOrg>("PATCH", org(id), o, as),
    members: (orgId: string, q: { q?: string; cursor?: string; limit?: number } = {}) =>
      call<Page<AppMember>>("GET", `${org(orgId)}/members${query(q)}`),
    /** `roles`: leave it out for an integrated application, which keeps its own permissions */
    addMember: (orgId: string, m: { email: string; name: string; roles?: string[]; delivery?: Delivery }, { as }: As = {}) =>
      call<AddedMember>("POST", `${org(orgId)}/members`, m, as),
    updateMember: (orgId: string, userId: string, m: { roles?: string[]; active?: boolean }, { as }: As = {}) =>
      call<AppMember>("PATCH", member(orgId, userId), m, as),
    removeMember: (orgId: string, userId: string, { as }: As = {}) => call<null>("DELETE", member(orgId, userId), undefined, as),
    /** another activation link, while nobody used one */
    activationLink: (orgId: string, userId: string, delivery: Delivery, { as }: As = {}) =>
      call<{ emailed: boolean; link: string | null }>("POST", `${member(orgId, userId)}/link`, { delivery }, as),
  };
}
