// Limits for files picked in the browser. Pure, so they are tested without a DOM.

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const IMAGE_MAX = 1024 * 1024;
export const UPLOAD_MAX = 5 * 1024 * 1024;
export const UPLOAD_COUNT = 5;
const UPLOAD_EXT = /\.(csv|json)$/i;

const MB = 1024 * 1024;
export const size = (n: number) => (n < MB ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / MB).toFixed(1).replace(".", ",")} MB`);

/** null = accepted; else the reason in Portuguese. SVG is refused: it can carry scripts. */
export function imageError(f: { type: string; size: number }): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(f.type)) return "Use PNG, JPG ou WebP.";
  if (f.size > IMAGE_MAX) return `A imagem tem ${size(f.size)}. O máximo é 1 MB.`;
  return null;
}

/** `accepted` = files already in the list without an error. */
export function uploadError(f: { name: string; size: number }, accepted: number): string | null {
  if (accepted >= UPLOAD_COUNT) return `Limite de ${UPLOAD_COUNT} arquivos.`;
  if (!UPLOAD_EXT.test(f.name)) return "Tipo não aceito: use CSV ou JSON.";
  if (f.size > UPLOAD_MAX) return `${size(f.size)}: o máximo é 5 MB.`;
  return null;
}
