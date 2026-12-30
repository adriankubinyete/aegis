// The look of the sign-in pages when a person comes from an application that has its own brand.

export type Brand = {
  name: string;
  clientId: string;
  iconUrl: string | null;
  /** #rrggbb; null: the Aegis look */
  color: string | null;
  /** text on top of `color`: black or white, whichever reads better */
  ink: string;
  /** where the application lives (the origin of its first redirect URI): for "Entrar" after a password was set */
  home: string | null;
  /** its sign-in page offers Google */
  googleLogin: boolean;
};

/** WCAG relative luminance decides between black and white text */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

/** The way back for another account: without the organization that was chosen in Aegis for this one. */
export function withoutPickedOrg(path: string): string {
  const [route, query = ""] = path.split("?", 2);
  const q = new URLSearchParams(query);
  if (route !== "/authorize" || !q.has("picked")) return path;
  q.delete("picked");
  q.delete("org");
  return `${route}?${q}`;
}

const WITH_APP = ["/invite", "/password", "/forgot"];
/**
 * The application a page is for, from its own address: `/authorize?client_id=`, `?app=` on the link pages, or whatever
 * a `return_to` leads to. Only a lookup key: an unknown one means no brand.
 */
export function clientIdOf(path: string, depth = 0): string | null {
  if (depth > 3) return null;
  let u: URL;
  try {
    u = new URL(path, "http://x");
  } catch {
    return null;
  }
  const back = u.searchParams.get("return_to");
  const id =
    u.pathname === "/authorize"
      ? u.searchParams.get("client_id")
      : ((WITH_APP.includes(u.pathname) ? u.searchParams.get("app") : null) ?? (back ? clientIdOf(back, depth + 1) : null));
  return id && id.length <= 64 ? id : null;
}
