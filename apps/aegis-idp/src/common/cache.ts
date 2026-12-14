import type Redis from "ioredis";

/**
 * Read cache for hot, rarely written rows. Rules: a key is read and invalidated only by the service that owns the
 * table (the `del` sits next to the write); every key has a TTL backstop; sessions, tokens, claims, single-use state
 * and audit are never cached. Values are JSON (Dates survive the round trip).
 */
export interface Cache {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
}

const TTL = 60;
const encode = (v: unknown) =>
  JSON.stringify(v, function (this: Record<string, unknown>, k, val) {
    const raw = this[k];
    return raw instanceof Date ? { $date: raw.toISOString() } : val;
  });
const decode = <T>(s: string): T =>
  JSON.parse(s, (_k, v) => (v && typeof v === "object" && typeof v.$date === "string" ? new Date(v.$date) : v));

/** Read-through: a cache miss loads and stores. `null`/`false` are not stored unless `keepEmpty` (no cache filling by unknown ids). */
export async function cached<T>(cache: Cache, key: string, load: () => Promise<T>, o: { keepEmpty?: boolean; ttl?: number } = {}) {
  const hit = await cache.get<T>(key);
  if (hit !== undefined) return hit;
  const v = await load();
  if (o.keepEmpty || (v !== null && v !== false)) await cache.set(key, v, o.ttl);
  return v;
}

/** No REDIS_URL: everything reads from Postgres, as before. */
export const noCache: Cache = { get: async () => undefined, set: async () => undefined, del: async () => undefined };

/** Per process, JSON-serialized like Redis (tests run the whole suite through it to catch missed invalidations). */
export function memoryCache(): Cache {
  const m = new Map<string, { v: string; exp: number }>();
  return {
    async get<T>(key: string) {
      const e = m.get(key);
      if (!e || e.exp < Date.now()) return undefined;
      return decode<T>(e.v);
    },
    async set(key, value, ttl = TTL) {
      m.set(key, { v: encode(value), exp: Date.now() + ttl * 1000 });
    },
    async del(...keys) {
      for (const k of keys) m.delete(k);
    },
  };
}

/** Errors never fail a request: a get falls back to the DB; a failed del is bounded by the TTL (and logged). */
export function redisCache(redis: Redis, warn: (msg: string, err: unknown) => void): Cache {
  const p = (k: string) => `aegis:c:${k}`;
  return {
    async get<T>(key: string) {
      try {
        const s = await redis.get(p(key));
        return s === null ? undefined : decode<T>(s);
      } catch (e) {
        warn("cache get failed", e);
        return undefined;
      }
    },
    async set(key, value, ttl = TTL) {
      await redis.set(p(key), encode(value), "EX", ttl).catch((e) => warn("cache set failed", e));
    },
    async del(...keys) {
      if (keys.length) await redis.del(...keys.map(p)).catch((e) => warn("cache del failed: stale for up to the TTL", e));
    },
  };
}
