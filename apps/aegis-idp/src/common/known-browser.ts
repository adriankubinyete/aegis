import { createHmac, timingSafeEqual } from "node:crypto";

export const KNOWN_COOKIE = "__Host-aegis_known";
export const KNOWN_MS = 180 * 24 * 3600 * 1000;
/** people who share one browser and stay known in it */
const MAX = 5;

/**
 * Marks a browser where someone already signed in, one mark per person. It opens nothing: it spares that person the wait
 * after wrong passwords, so a stranger who keeps guessing cannot keep them out, and the email about a new access.
 */
export function knownBrowser(secret: string) {
  const sign = (userId: string) => createHmac("sha256", secret).update(`known-browser:${userId}`).digest("base64url");
  const same = (x: string, y: string) => {
    const a = Buffer.from(x),
      b = Buffer.from(y);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const marks = (cookie: string | undefined) => (cookie ?? "").split(".", MAX);
  return {
    /** the new cookie: this person first, then who was there before */
    issue(cookie: string | undefined, userId: string) {
      const mine = sign(userId);
      const others = marks(cookie).filter((m) => m.length === mine.length && !same(m, mine));
      return [mine, ...others].slice(0, MAX).join(".");
    },
    is(cookie: string | undefined, userId: string) {
      const mine = sign(userId);
      return marks(cookie).some((m) => same(m, mine));
    },
  };
}
export type KnownBrowser = ReturnType<typeof knownBrowser>;
