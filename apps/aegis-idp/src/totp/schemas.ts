import { z } from "zod";
import { returnTo } from "../common/schemas";

/** 6 digits; spaces are ignored ("123 456" as many apps display it). */
export const totpCode = z
  .string()
  .max(64)
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "6 digits"));
export const stepupTotpBody = z.object({ code: totpCode, return_to: returnTo.optional() });
export const totpSetupDto = z.object({
  secret: z.string().describe("base32 secret, for manual entry"),
  uri: z.string().describe("otpauth:// URI"),
  qrSvg: z.string().describe("the URI as a QR code (SVG markup)"),
});
