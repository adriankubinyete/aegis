// The console's settings over the env: what other modules may ask of them.
export type Smtp = { host: string; port: number; user?: string; password?: string; from: string };
export type Links = { helpUrl?: string; privacyUrl?: string };
export type Source = "console" | "env";

export interface SettingsService {
  /** the SMTP in use, password unsealed; null = email is off */
  smtp(): Promise<(Smtp & { source: Source }) | null>;
  links(): Promise<Links & { source: Source }>;
  /** for the page templates: the last links read, refreshed in the background */
  linksNow(): Links;
  feedback(): Promise<{ url?: string; source: Source }>;
  /** for the console: never the password, only whether there is one */
  view(): Promise<{
    smtp: { host: string; port: number; user?: string; from: string; passwordSet: boolean } | null;
    smtpSource: Source;
    links: Links & { source: Source };
    feedback: { url?: string; source: Source };
  }>;
  /** null: back to the env. `password` undefined keeps the one in use (the console's, or else the env's) */
  setSmtp(actorId: string, v: (Omit<Smtp, "password"> & { password?: string | null }) | null): Promise<void>;
  setLinks(actorId: string, v: Links | null): Promise<void>;
  setFeedback(actorId: string, v: { url: string } | null): Promise<void>;
}
