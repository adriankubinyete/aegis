// Where everything is. The server writes it in the page (common/static.ts in the IdP); without it (vite, tests) one
// address serves everything.
type Config = {
  /** where the console is on its address */
  base: string;
  /** the API and the sign-in pages; "" = this same address */
  api: string;
  auth: string;
};

export function parseConfig(raw: string | null | undefined): Config {
  const c = JSON.parse(raw || "{}") as Partial<Config>;
  return { base: c.base ?? "/console/", api: c.api ?? "", auth: c.auth ?? "" };
}

export const CONFIG = parseConfig(
  typeof document === "undefined" ? null : document.querySelector<HTMLMetaElement>('meta[name="aegis-config"]')?.content,
);
/** the console has its own address: it needs its own session (session.ts) */
export const SPLIT = CONFIG.auth !== "";
/** something the API serves (a picture) */
export const apiUrl = (path: string) => `${CONFIG.api}${path}`;
/** a page of the sign-in address */
export const authUrl = (path: string) => `${CONFIG.auth}${path}`;
/** a page of the console as the sign-in address knows it: there it is always under /console/ */
export const returnPath = (path: string) => (SPLIT ? `/console${path}` : path);
