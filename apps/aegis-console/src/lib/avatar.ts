// Avatars for apps, organizations and people: the image when there is one, else initials on a fixed color.
import { apiUrl } from "../config";

/** The first letter of each word, at most 3, upper case: "Batata Frita Telecom" -> "BFT". Symbols are skipped. */
export function initials(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0] ?? "") // the first letter or digit: "[AT]" -> "A"
    .slice(0, 3)
    .join("");
  return letters.toLocaleUpperCase("pt-BR") || "?";
}

/** Dark enough for white text (WCAG AA 4.5:1) on light and dark themes. */
const PALETTE = [
  "#1d4ed8", // blue
  "#6d28d9", // violet
  "#a21caf", // fuchsia
  "#be185d", // pink
  "#b91c1c", // red
  "#c2410c", // orange
  "#a16207", // amber
  "#4d7c0f", // lime
  "#15803d", // green
  "#0f766e", // teal
  "#0e7490", // cyan
  "#4338ca", // indigo
];

/** The same id always gets the same color (FNV-1a hash). */
export function avatarColor(id: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return PALETTE[(h >>> 0) % PALETTE.length] as string;
}

/** The image URL, versioned by when it changed (a new image is a new URL); null without an image. */
export function imageUrl(kind: "orgs" | "users", id: string, updatedAt: string | null | undefined, file: "icon" | "avatar") {
  return updatedAt ? apiUrl(`/${kind}/${id}/${file}?v=${Date.parse(updatedAt)}`) : null;
}
export const orgIcon = (o: { id: string; iconUpdatedAt?: string | null }) => imageUrl("orgs", o.id, o.iconUpdatedAt, "icon");
export const userAvatar = (id: string, avatarUpdatedAt?: string | null) => imageUrl("users", id, avatarUpdatedAt, "avatar");
