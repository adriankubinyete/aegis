export const cookieOpts = (expires?: Date) => ({ httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", expires });
