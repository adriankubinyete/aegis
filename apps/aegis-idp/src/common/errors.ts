import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public details?: unknown,
  ) {
    super(message ?? code);
  }
}
export const unauthorized = (m = "Authentication required") => new AppError(401, "unauthorized", m);
export const mfaRequired = () => new AppError(401, "mfa_required", "Confirm with a second factor (passkey or authenticator app) first");
export const forbidden = (m = "Forbidden") => new AppError(403, "forbidden", m);
export const ipNotAllowed = (ip: string) =>
  new AppError(403, "ip_not_allowed", `People with access to Aegis cannot use the console from ${ip}`);
export const notFound = (what = "Resource") => new AppError(404, "not_found", `${what} not found`);
export const unprocessable = (m: string, details?: unknown) => new AppError(422, "unprocessable_entity", m, details);
export const conflict = (m: string) => new AppError(409, "conflict", m);
export const badRequest = (m: string, details?: unknown) => new AppError(400, "bad_request", m, details);

/** For the access log. Validation: the paths of the refused fields, never their values. Else the message, with no email in it. */
function logReason(err: unknown, message: string, details: unknown) {
  if (hasZodFastifySchemaValidationErrors(err)) {
    const paths = (details as { path: string }[]).slice(0, 5).map((d) => d.path || "/");
    return `invalid fields: ${paths.join(" ")}`;
  }
  return message.replace(/[^\s@]+@[^\s@]+/g, "[email]").slice(0, 300);
}

/** The path of an unknown route, for the access log: no query string, no email, no long value (it could be a token). */
export const logPath = (url: string) =>
  (url.split("?")[0] ?? "")
    .replace(/[^/]*(@|%40)[^/]*/gi, "[email]")
    .replace(/[\w-]{20,}/g, "[...]")
    .slice(0, 100);

/** Uniform error shape: { error: { code, message, details?, requestId } }. Never leaks stacks. */
export function uniformErrorHandler(err: FastifyError | AppError, req: FastifyRequest, reply: FastifyReply) {
  {
    let status = 500,
      code = "internal_error",
      message = "Internal server error",
      details: unknown;
    if (err instanceof AppError) ({ status, code, message, details } = err);
    else if (hasZodFastifySchemaValidationErrors(err)) {
      status = 400;
      code = "validation_error";
      message = "Invalid request";
      details = err.validation.map((v) => ({ path: v.instancePath, message: v.message }));
    } else if ("statusCode" in err && err.statusCode && err.statusCode < 500) {
      status = err.statusCode;
      code = (err.code ?? "bad_request").toLowerCase();
      message = err.message;
    }
    req.logError = { error: code, reason: logReason(err, message, details) };
    if (status >= 500) req.log.error({ ns: "http", err }, "unhandled error");
    return reply.status(status).send({ error: { code, message, details, requestId: req.id } });
  }
}

export function installErrorHandler(app: FastifyInstance) {
  app.setErrorHandler(uniformErrorHandler);
  app.setNotFoundHandler((req, reply) => {
    req.logError = { error: "route_not_found", reason: logPath(req.url) };
    return reply.status(404).send({ error: { code: "not_found", message: "Route not found", requestId: req.id } });
  });
}
