import { z } from "zod";
import { email, uuid } from "../common/schemas";

export const userDto = z.object({
  id: uuid,
  kind: z.enum(["HUMAN", "SERVICE"]),
  email: z.string(),
  name: z.string(),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  createdAt: z.date(),
});
export const createUserBody = z.object({ email, name: z.string().min(1).max(120), kind: z.enum(["HUMAN", "SERVICE"]).default("HUMAN") });
