import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** `::ffff:a9fe:a9fe` or `::ffff:169.254.169.254` -> the IPv4 inside, else null */
function mapped(ip: string): string | null {
  const m = /^::ffff:(?:([\d.]+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i.exec(ip);
  if (!m) return null;
  if (m[1]) return m[1];
  const n = (Number.parseInt(m[2]!, 16) << 16) | Number.parseInt(m[3]!, 16);
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
}
/** this machine, or the link-local range (cloud metadata lives there) */
function local(ip: string): boolean {
  const v4 = isIP(ip) === 4 ? ip : mapped(ip);
  if (v4) return /^(0|127)\./.test(v4) || v4.startsWith("169.254.");
  return ip === "::" || ip === "::1" || /^fe[89ab]/i.test(ip);
}

/** Why an address may not be called, or null. Outside production anything goes (a receiver on localhost). */
export async function checkTarget(url: string, production: boolean): Promise<string | null> {
  if (!production) return null;
  const u = new URL(url);
  if (u.protocol !== "https:") return "Webhook address must use https";
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!ips.length) return "Webhook address not found by name";
  return ips.some(local) ? "Webhook address not allowed" : null;
}
