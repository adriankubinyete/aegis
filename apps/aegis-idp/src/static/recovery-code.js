const clean = (value) => value.toUpperCase().replace(/[^0-9A-Z]/g, "");
/** codes made before the current format are 16 hex digits */
const hex = (chars) => /^[0-9A-F]*$/.test(chars);

/** A recovery code as it is written down, `XXXX-XXXX-XXXX`, from whatever was typed or pasted. */
export function formatRecoveryCode(value) {
  const chars = clean(value);
  const kept = chars.slice(0, hex(chars.slice(0, 16)) ? 16 : 12);
  return (kept.match(/.{1,4}/g) ?? []).join("-");
}

/** Nothing more to type: it can be sent. 12 hex digits may still be the start of an old code. */
export const isWholeRecoveryCode = (value) => {
  const chars = clean(value);
  return chars.length === 16 || (chars.length === 12 && !hex(chars));
};
