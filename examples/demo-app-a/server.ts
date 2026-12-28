import { can, createAegis } from "@pvx/aegis";

// Register this app in Aegis first (see README): slug "demo-a", redirect URI http://localhost:4000/callback
const aegis = createAegis({
  issuer: process.env.AEGIS_ISSUER ?? "http://localhost:3000",
  clientId: process.env.AEGIS_CLIENT_ID!,
  redirectUri: "http://localhost:4000/callback",
});
const pending = new Map<string, { state: string; nonce: string; verifier: string }>(); // keyed by state; use a real session store
const sessions = new Map<string, Awaited<ReturnType<typeof aegis.verifyAccessToken>>>();
const sid = (req: Request) => /demo_sid=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1];

Bun.serve({
  port: 4000,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/login") {
      const a = aegis.authorizeUrl({ org: url.searchParams.get("org") ?? undefined });
      pending.set(a.state, a);
      return Response.redirect(a.url, 303);
    }
    if (url.pathname === "/callback") {
      const saved = pending.get(url.searchParams.get("state") ?? "");
      if (!saved) return new Response("unknown state", { status: 400 });
      pending.delete(saved.state);
      try {
        const tokens = await aegis.handleCallback(url.searchParams, saved);
        const claims = await aegis.verifyAccessToken(tokens.access_token);
        const id = crypto.randomUUID();
        sessions.set(id, claims);
        return new Response(null, {
          status: 303,
          headers: { location: "/", "set-cookie": `demo_sid=${id}; HttpOnly; SameSite=Lax; Path=/` },
        });
      } catch (e) {
        return new Response(String(e), { status: 400 });
      }
    }
    const claims = sessions.get(sid(req) ?? "");
    if (!claims) return new Response('<a href="/login">Sign in with Aegis</a>', { headers: { "content-type": "text/html" } });
    return Response.json({
      app: "demo-a",
      org: claims.org_slug,
      role: claims.org_role,
      roles: claims.roles,
      permissions: claims.permissions,
      canRead: can(claims, "demo-a:items:read"),
    });
  },
});
console.log("demo-app-a on http://localhost:4000");
