// A barebones product ("Ramal") on top of Aegis. It shows, in one small file, the three things a real one does:
//   1. sign in with Aegis, with Ramal's own name and color on the page;
//   2. manage its companies and people from its own screens, through /v1 (no Aegis console);
//   3. end sessions at once when Aegis says access changed (webhook).
// Who may do what INSIDE Ramal is Ramal's rule (the `roles` checks below). Aegis only limits what Ramal can reach.
// Sessions and the webhook log live in memory: a demo. Set up and run: `bun run demo` (from the repo root).
import { AegisApiError, type AppMember, createAegis, createProvisioning, verifyWebhook, type WebhookEvent } from "@pvx/aegis";
import { type Flash, type Html, html, page } from "./html";

const env = (k: string) =>
  process.env[k] ??
  (() => {
    throw new Error(`${k} is missing: run "bun run demo" from the repo root`);
  })();
const ISSUER = process.env.AEGIS_ISSUER ?? "http://localhost:3000";
const PORT = Number(process.env.PORT ?? 4100);
const ORIGIN = `http://localhost:${PORT}`;
const client = { issuer: ISSUER, clientId: env("AEGIS_CLIENT_ID"), clientSecret: env("AEGIS_CLIENT_SECRET") };
const aegis = createAegis({ ...client, redirectUri: `${ORIGIN}/callback` });
const api = createProvisioning(client);
const ROLES = ["agente", "admin", "master"]; // admin: manages the team of a company; master: creates companies too

type Session = {
  user: string;
  name: string;
  email: string;
  org: string;
  orgName: string;
  roles: string[];
  idToken: string;
  /** when the person signed in to Aegis, in seconds */
  authTime: number;
  flash?: Flash;
};
const sessions = new Map<string, Session>();
/** `remove`: waiting for this session's person to confirm who they are, to remove someone from the team */
type Pending = { state: string; nonce: string; verifier: string; authAfter?: number; remove?: { sid: string; userId: string } };
const pending = new Map<string, Pending>();
const log: { at: Date; event: WebhookEvent; ended: number }[] = [];

const sid = (req: Request) => /(?:^|; )ramal_sid=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1] ?? "";
const go = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { location: to, ...headers } });
/** back to a page with a message; it waits in the session, so an activation link never lands in a URL */
const say = (s: Session, to: string, text: string, link?: string | null) => {
  s.flash = { text, link: link ?? null };
  return go(to);
};

// ---- 1. sign-in
function login(remove?: Pending["remove"]) {
  const a = aegis.authorizeUrl(remove ? { maxAge: 0 } : {}); // maxAge 0: ask for the password again
  pending.set(a.state, { ...a, remove });
  if (pending.size > 1000) pending.delete(pending.keys().next().value!); // abandoned sign-ins
  return go(a.url);
}
async function callback(req: Request, url: URL) {
  const saved = pending.get(url.searchParams.get("state") ?? "");
  if (!saved) return go("/");
  pending.delete(saved.state);
  if (saved.remove) return confirmed(req, url, saved, saved.remove);
  if (url.searchParams.get("error"))
    return page(
      null,
      "Sem acesso",
      html`<p>Sua conta não tem acesso ao Ramal, ou ele foi suspenso.</p><a class="btn" href="/login">Tentar de novo</a>`,
    );
  const tokens = await aegis.handleCallback(url.searchParams, saved);
  const c = await aegis.verifyAccessToken(tokens.access_token);
  const who = await (await fetch(`${ISSUER}/userinfo`, { headers: { authorization: `Bearer ${tokens.access_token}` } })).json();
  const id = crypto.randomUUID();
  sessions.set(id, {
    user: c.sub,
    name: who.name,
    email: who.email,
    org: c.org_id,
    orgName: (await api.org(c.org_id)).name,
    roles: c.roles,
    authTime: c.auth_time,
    idToken: tokens.id_token!,
  });
  return go("/", { "set-cookie": `ramal_sid=${id}; HttpOnly; SameSite=Lax; Path=/` });
}
/** Back from "Confirme que é você": only now the person is removed. */
async function confirmed(req: Request, url: URL, saved: Pending, remove: { sid: string; userId: string }) {
  const s = sessions.get(remove.sid);
  if (!s || sid(req) !== remove.sid) return go("/");
  if (url.searchParams.get("error")) return say(s, "/equipe", "Não foi possível confirmar. Ninguém foi removido.");
  const tokens = await aegis.handleCallback(url.searchParams, saved).catch(() => null); // refuses an old sign-in
  if (!tokens) return say(s, "/equipe", "Não foi possível confirmar. Ninguém foi removido.");
  const c = await aegis.verifyAccessToken(tokens.access_token);
  if (c.sub !== s.user) return say(s, "/equipe", "A confirmação foi feita com outra conta. Ninguém foi removido.");
  if (!s.roles.some((r) => SECTIONS.equipe!.includes(r))) return go("/"); // the role may have changed meanwhile
  s.authTime = c.auth_time;
  await api.removeMember(s.org, remove.userId, { as: s.user });
  return say(s, "/equipe", "Pessoa removida.");
}

// ---- 2. companies and people, through /v1
const stateOf = (m: AppMember) => {
  if (m.blocked) return "bloqueada no Aegis";
  if (!m.active) return "suspensa";
  return m.activated ? "ativa" : "aguardando ativação";
};
const button = (to: string, label: string, kind = "") =>
  html`<form method="post" action="${to}" class="row"><button class="${kind}">${label}</button></form>`;
const choose = (names: string[], now: string[] = []) =>
  html`<select name="role">${names.map((r) => html`<option ${now.includes(r) ? "selected" : ""}>${r}</option>`)}</select>`;
function actions(m: AppMember) {
  const to = `/equipe/${m.user_id}`;
  return html`<form method="post" action="${to}/papel" class="row">${choose(ROLES, m.roles)}<button>Trocar</button></form>
    ${m.active ? button(`${to}/suspender`, "Suspender") : button(`${to}/reativar`, "Reativar")}
    ${m.activated ? "" : button(`${to}/link`, "Novo link")}
    ${button(`${to}/remover`, "Remover", "danger")}`;
}
async function team(s: Session) {
  const { items } = await api.members(s.org, { limit: 100 });
  const row = (m: AppMember) =>
    html`<tr><td><b>${m.name}</b><br><small>${m.email}</small></td><td>${stateOf(m)}</td><td>${
      m.user_id === s.user ? html`<small>${m.roles.join(", ")} (você)</small>` : actions(m)
    }</td></tr>`;
  return html`<h2>Equipe</h2><table>${items.map(row)}</table>
    <h2>Adicionar pessoa</h2>
    <form method="post" action="/equipe" class="card">
      <input name="name" placeholder="Nome" maxlength="120" required><input name="email" type="email" placeholder="E-mail" maxlength="254" required>
      ${choose(ROLES.slice(0, 2))}<button class="primary">Adicionar</button>
    </form>`;
}
async function addPerson(s: Session, f: FormData) {
  const r = await api.addMember(
    s.org,
    { email: text(f, "email"), name: text(f, "name"), roles: [role(f)], delivery: "link" },
    { as: s.user },
  );
  if (r.status === "created") return say(s, "/equipe", "Conta criada. Envie este link para a pessoa escolher a senha:", r.link);
  if (r.status === "invited") return say(s, "/equipe", "Essa pessoa já tem conta: ela precisa aceitar o convite.", r.link);
  return say(s, "/equipe", "Essa pessoa já fazia parte da empresa.");
}
async function changePerson(req: Request, s: Session, userId: string, action: string, f: FormData) {
  if (userId === s.user) return say(s, "/equipe", "Você não pode mudar o próprio acesso.");
  const as = { as: s.user };
  if (action === "papel") await api.updateMember(s.org, userId, { roles: [role(f)] }, as);
  else if (action === "suspender") await api.updateMember(s.org, userId, { active: false }, as);
  else if (action === "reativar") await api.updateMember(s.org, userId, { active: true }, as);
  else if (action === "remover") return login({ sid: sid(req), userId });
  else if (action === "link")
    return say(s, "/equipe", "Novo link de ativação:", (await api.activationLink(s.org, userId, "link", as)).link);
  else return new Response("not found", { status: 404 });
  return say(s, "/equipe", "Feito.");
}
async function companies() {
  const { items } = await api.orgs({ limit: 100 });
  return html`<h2>Empresas</h2><table>${items.map((o) => html`<tr><td><b>${o.name}</b><br><small>${o.slug}</small></td><td>${o.blocked ? "suspensa no Aegis" : o.active ? "ativa" : "fechada"}</td></tr>`)}</table>
    <h2>Nova empresa</h2>
    <form method="post" action="/empresas" class="card">
      <input name="company" placeholder="Nome da empresa" maxlength="120" required><input name="name" placeholder="Nome do administrador" maxlength="120" required>
      <input name="email" type="email" placeholder="E-mail do administrador" maxlength="254" required><button class="primary">Criar</button>
    </form>`;
}
async function addCompany(s: Session, f: FormData) {
  // a real product sends its own id here, so a retry never makes a second company
  const org = await api.createOrg({ name: text(f, "company"), external_ref: crypto.randomUUID() }, { as: s.user });
  const r = await api.addMember(
    org.id,
    { email: text(f, "email"), name: text(f, "name"), roles: ["admin"], delivery: "link" },
    { as: s.user },
  );
  return say(s, "/empresas", `${org.name} criada. Envie o link ao administrador:`, r.link);
}
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const role = (f: FormData) => ROLES.find((r) => r === f.get("role")) ?? "agente";

// ---- 3. Aegis tells: end or update the sessions
async function webhook(req: Request) {
  let event: WebhookEvent;
  try {
    event = verifyWebhook(env("AEGIS_WEBHOOK_SECRET"), req.headers, await req.text());
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  let ended = 0;
  for (const [id, s] of sessions) {
    const e = event;
    const about =
      (e.type === "member.updated" && e.data.user_id === s.user && e.data.org_id === s.org) ||
      (e.type === "org.updated" && e.data.org_id === s.org) ||
      (e.type === "user.signed_out" && e.data.user_id === s.user && s.authTime < e.data.before);
    if (!about) continue;
    if (e.type === "user.signed_out" || ("access" in e.data && !e.data.access)) {
      sessions.delete(id);
      ended++;
    } else if (e.type === "member.updated") s.roles = e.data.roles;
  }
  log.unshift({ at: new Date(), event, ended });
  log.length = Math.min(log.length, 50);
  return new Response(null, { status: 204 });
}
const notices = () => html`<h2>Avisos do Aegis</h2><p><small>O que chegou em /webhooks/aegis, do mais novo para o mais antigo.</small></p>
  <table>${log.map((l) => html`<tr><td>${l.at.toLocaleTimeString("pt-BR")}</td><td><b>${l.event.type}</b><br><small>${JSON.stringify(l.event.data)}</small></td><td>${l.ended ? `${l.ended} sessão encerrada` : ""}</td></tr>`)}</table>`;

const home = (s: Session): Html => html`<h2>Olá, ${s.name}</h2>
  <p>Você entrou em <b>${s.orgName}</b> como <b>${s.roles.join(", ") || "sem papel"}</b>.</p>
  <p><small>Se alguém suspender você no Ramal ou no Aegis, esta página sai sozinha em poucos segundos.</small></p>`;

/** who may open each section: the product's own rule */
const SECTIONS: Record<string, string[]> = { equipe: ["admin", "master"], empresas: ["master"], avisos: ["master"] };
async function show(s: Session, section: string) {
  if (section === "equipe") return page(s, "Equipe", await team(s));
  if (section === "empresas") return page(s, "Empresas", await companies());
  if (section === "avisos") return page(s, "Avisos", notices());
  return page(s, "Início", home(s));
}
async function act(req: Request, s: Session, [section, id, action]: string[]) {
  if (req.headers.get("origin") !== ORIGIN) return new Response("cross-site post", { status: 403 });
  const f = await req.formData();
  if (section === "equipe") return id ? changePerson(req, s, id, action ?? "", f) : addPerson(s, f);
  if (section === "empresas") return addCompany(s, f);
  return new Response("not found", { status: 404 });
}
async function signedIn(req: Request, url: URL, s: Session): Promise<Response> {
  const path = url.pathname.split("/").slice(1);
  const need = SECTIONS[path[0] ?? ""];
  if (need && !s.roles.some((r) => need.includes(r))) return page(s, "Sem permissão", html`<p>Seu papel no Ramal não permite isso.</p>`);
  return req.method === "POST" ? act(req, s, path) : show(s, path[0] ?? "");
}
function signOut(req: Request, s?: Session) {
  sessions.delete(sid(req));
  return go(s ? aegis.logoutUrl(s.idToken, `${ORIGIN}/`) : "/");
}
async function route(req: Request, url: URL) {
  const s = sessions.get(sid(req));
  switch (url.pathname) {
    case "/webhooks/aegis":
      return webhook(req);
    case "/login":
      return login();
    case "/callback":
      return callback(req, url);
    case "/alive": // the pages ask: still signed in?
      return new Response(null, { status: s ? 204 : 401 });
    case "/sair":
      return signOut(req, s);
  }
  return s ? signedIn(req, url, s) : page(null, "Ramal", html`<p>Telefonia para a sua empresa.</p><a class="btn" href="/login">Entrar</a>`);
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    try {
      return await route(req, new URL(req.url));
    } catch (e) {
      console.error(e);
      const why = e instanceof AegisApiError ? `O Aegis recusou: ${e.message}` : "Algo deu errado. Veja o terminal.";
      return page(sessions.get(sid(req)) ?? null, "Erro", html`<p>${why}</p><a class="btn" href="/">Voltar</a>`);
    }
  },
});
console.log(`Ramal (demo) em ${ORIGIN}`);
