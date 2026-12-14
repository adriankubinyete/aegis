import { z } from "zod";
import { returnTo } from "../common/schemas";

export const recoveryBody = z.object({ code: z.string().min(12).max(64), return_to: returnTo.optional() });
export const codesDto = z.object({ codes: z.array(z.string()).describe("shown once: store them somewhere safe") });
export const remainingDto = z.object({ remaining: z.number().int() });
export const pageQuery = z.object({ return_to: returnTo.optional() });
