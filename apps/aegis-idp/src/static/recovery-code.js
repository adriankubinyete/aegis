/** A recovery code as it is written down, `XXXX-XXXX-XXXX`, from whatever was typed or pasted. */
export const formatRecoveryCode = (value) =>
  (
    value
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "")
      .slice(0, 12)
      .match(/.{1,4}/g) ?? []
  ).join("-");
