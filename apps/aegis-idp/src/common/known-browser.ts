import { createHmac, timingSafeEqual } from "node:crypto";

export const KNOWN_COOKIE = "__Host-aegis_known";
export const KNOWN_MS = 180 * 24 * 3600 * 1000;

/**
 * Marks a browser where someone already signed in with their password. It opens nothing: it only spares that person the
 * wait after wrong passwords, so a stranger who keeps guessing cannot keep them out.
 */
export function knownBrowser(secret: string) {
  const sign = (userId: string) => createHmac("sha256", secret).update(`known-browser:${userId}`).digest("base64url");
  return {
    issue: sign,
    is(cookie: string | undefined, userId: string) {
      const a = Buffer.from(cookie ?? ""),
        b = Buffer.from(sign(userId));
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}
export type KnownBrowser = ReturnType<typeof knownBrowser>;
