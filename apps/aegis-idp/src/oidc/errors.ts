/** RFC 6749 §5.2 error. Carried by /token, /userinfo; /authorize turns it into a redirect or an error page. */
export class OAuthError extends Error {
  constructor(
    public error: string,
    public description?: string,
    public status = 400,
    /** who it happened to, for the log */
    public userId?: string,
  ) {
    super(error);
  }
}
