// Tiny templates: everything interpolated is escaped, unless it is already Html.
export class Html {
  constructor(public s: string) {}
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (v: unknown): string => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(show).join("") : esc(String(v ?? "")));
export const html = (t: TemplateStringsArray, ...v: unknown[]) => new Html(t.reduce((a, p, i) => a + show(v[i - 1]) + p));

const CSS = `body{margin:0;background:#fff7ed;color:#1c1917;font:15px/1.5 system-ui,sans-serif}header{display:flex;gap:18px;align-items:center;padding:12px 20px;background:#f97316}header b{margin-right:auto;font-size:18px}header a{color:#000;text-decoration:none}main{max-width:860px;margin:24px auto;padding:0 16px}table{width:100%;border-collapse:collapse;background:#fff}td{padding:10px;border:1px solid #fed7aa}small{color:#78716c}button,select,input{padding:6px 10px;border:1px solid #d6d3d1;border-radius:6px;background:#fff;font:inherit}.row{display:inline-flex;gap:4px;margin:2px}.card{display:flex;flex-wrap:wrap;gap:8px}.primary,.btn{background:#f97316;border-color:#f97316;color:#000}.btn{display:inline-block;padding:9px 18px;border-radius:6px;text-decoration:none}.danger{color:#b91c1c}.ok{padding:12px;background:#fff;border:1px solid #f97316;border-radius:6px}.ok input{width:100%;box-sizing:border-box;margin-top:8px;font-family:monospace}`;
export type Flash = { text: string; link: string | null };
type Who = { roles: string[]; email: string; flash?: Flash } | null;

export function page(s: Who, title: string, body: Html): Response {
  const can = (...r: string[]) => s?.roles.some((x) => r.includes(x));
  const flash = s?.flash;
  if (s) s.flash = undefined; // shown once
  const doc = html`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} · Ramal</title><style>${new Html(CSS)}</style>
<header><b>Ramal</b>${s ? html`<a href="/">Início</a>${can("admin", "master") ? html`<a href="/equipe">Equipe</a>` : ""}${can("master") ? html`<a href="/empresas">Empresas</a><a href="/avisos">Avisos</a>` : ""}<a href="/sair">Sair (${s.email})</a>` : ""}</header>
<main>${flash ? html`<p class="ok">${flash.text}${flash.link ? html`<input readonly value="${flash.link}" onfocus="this.select()">` : ""}</p>` : ""}${body}</main>
${s ? new Html(`<script>setInterval(async()=>{if((await fetch("/alive")).status===401)location.href="/"},2000)</script>`) : ""}</html>`;
  return new Response(doc.s, {
    headers: { "content-type": "text/html; charset=utf-8", "referrer-policy": "same-origin", "cache-control": "no-store" },
  });
}
