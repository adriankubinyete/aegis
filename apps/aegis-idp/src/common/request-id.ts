import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";

const SAFE = /^[A-Za-z0-9._-]{8,64}$/;
/** Trust an incoming x-request-id only if it is short and boring; otherwise generate one. */
export function genReqId(req: IncomingMessage): string {
  const h = req.headers["x-request-id"];
  return typeof h === "string" && SAFE.test(h) ? h : randomUUID();
}
