const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64");

/** AES-GCM encryption at rest with the env KEK (`KEY_ENCRYPTION_KEY`). Output: `<iv>.<ciphertext>` in base64. */
export const sealer = (kekB64: string) => {
  const kek = crypto.subtle.importKey("raw", Buffer.from(kekB64, "base64"), "AES-GCM", false, ["encrypt", "decrypt"]);
  return {
    async seal(plain: string) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await kek, new TextEncoder().encode(plain)))}`;
    },
    async unseal(s: string) {
      const [iv, ct] = s.split(".").map((p) => Buffer.from(p, "base64"));
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await kek, ct!));
    },
  };
};
export type Sealer = ReturnType<typeof sealer>;
