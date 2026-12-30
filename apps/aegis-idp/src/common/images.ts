// Uploaded images (app and org icons, user pictures): one set of rules for all of them.
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { badRequest } from "./errors";

export const IMAGE_MAX_BYTES = 256 * 1024;
export type ImageType = "image/png" | "image/jpeg" | "image/webp";
export type StoredImage = { type: string; data: Uint8Array };

/** The image type from its first bytes (never from the client). SVG is refused on purpose: it can carry script. */
export function imageType(b: Uint8Array): ImageType | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** Decoded bytes and their type, or a 400 for anything that is not a small PNG, JPEG or WebP. */
export function checkImage(data: Uint8Array): { type: ImageType; data: Uint8Array<ArrayBuffer> } {
  if (data.length > IMAGE_MAX_BYTES) throw badRequest(`The image must be at most ${IMAGE_MAX_BYTES / 1024} KiB`);
  const type = imageType(data);
  if (!type) throw badRequest("The image must be a PNG, JPEG or WebP");
  return { type, data: new Uint8Array(data) };
}

/** base64 of at most 256 KiB (the decoded size and the type are checked by checkImage) */
export const imageBody = z.object({
  image: z
    .string()
    .max(Math.ceil(IMAGE_MAX_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "must be base64")
    .describe("PNG, JPEG or WebP, base64, at most 256 KiB decoded. SVG is refused."),
});
export const decodeImage = (b64: string) => checkImage(Buffer.from(b64, "base64"));

/** Sends a stored image with headers that keep it inert; a versioned URL (`?v=`) may be cached for a year. */
export function sendImage(reply: FastifyReply, img: StoredImage, versioned: boolean, scope: "public" | "private") {
  return reply
    .type(img.type)
    .header("x-content-type-options", "nosniff")
    .header("content-security-policy", "default-src 'none'; sandbox")
    .header("cache-control", versioned ? `${scope}, max-age=31536000, immutable` : `${scope}, max-age=300`)
    .send(Buffer.from(img.data));
}

/** The image inside the page itself, for one whose address needs a session the reader may not have. */
export const imageDataUrl = (img: StoredImage | null): string | null =>
  img && `data:${img.type};base64,${Buffer.from(img.data).toString("base64")}`;

/** a person's picture as the applications get it: opens without a session, so the address is the secret */
export const pictureUrl = (issuer: string, key: string) => `${issuer.replace(/\/$/, "")}/pictures/${key}`;

/** an app's public icon URL; its version makes a new icon a new URL (served with a long cache) */
export const appIconUrl = (a: { clientId: string; iconUpdatedAt: Date | null }) =>
  a.iconUpdatedAt ? `/apps/${a.clientId}/icon?v=${new Date(a.iconUpdatedAt).getTime()}` : null;
