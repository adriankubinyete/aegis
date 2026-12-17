// Pure helpers of the chip list input (ChipInput): split pasted text, add without duplicates, validate URIs.

/** One value per line, comma or space (URIs contain none of them). */
export const splitChips = (text: string) =>
  text
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Appends new values, skipping duplicates, up to `max` items. */
export function addChips(list: string[], values: string[], max: number): string[] {
  const out = [...list];
  for (const v of values) if (out.length < max && !out.includes(v)) out.push(v);
  return out;
}

/** Same rule as the IdP (applications/schemas.ts redirectUri): the API stays the real check. */
export function isRedirectUri(v: string): boolean {
  try {
    const u = new URL(v);
    return !u.hash && (u.protocol === "https:" || u.protocol === "http:");
  } catch {
    return false;
  }
}

/** Why a redirect URI is refused, in one short line (null = valid). Same rule as isRedirectUri. */
export function redirectUriProblem(v: string): string | null {
  if (isRedirectUri(v)) return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return `Falta o https://. Ex.: https://${v.replace(/^\/+/, "")}`;
  }
  if (u.hash) return "Tire o #fragmento do fim.";
  return "Use http:// ou https://.";
}
