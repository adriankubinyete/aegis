export type Attempt = { ok: boolean; status: number | null; error: string | null };
export type WebhookStatus = {
  url: string | null;
  /** waiting to be sent, or to be tried again */
  pending: number;
  failed: number;
  recent: {
    id: string;
    type: string;
    state: "sent" | "waiting" | "failed";
    attempts: number;
    last_status: number | null;
    last_error: string | null;
    at: Date;
  }[];
};

/** Every application's queue at a glance, for the health page. */
export type WebhooksOverview = {
  /** waiting to be sent, or to be tried again */
  pending: number;
  oldestPendingAt: Date | null;
  /** gave up in the last 24 hours */
  failed24h: number;
  /** the applications with those, most first (at most 5) */
  failing: { applicationId: string; name: string; failed: number; lastError: string | null }[];
};

/** Tells applications that access to them changed. Database triggers queue the events; this sends them. */
export interface WebhooksService {
  status(applicationId: string): Promise<WebhookStatus>;
  overview(): Promise<WebhooksOverview>;
  /** `secret` only for a first endpoint: shown once. 409 for the system app. */
  setUrl(applicationId: string, url: string): Promise<{ url: string; secret: string | null }>;
  /** The old secret also signs for 24 hours. */
  rotateSecret(applicationId: string): Promise<string>;
  remove(applicationId: string): Promise<void>;
  /** Sends a `ping` now and says what came back. */
  test(applicationId: string): Promise<Attempt>;
  /** Queues the failed events again; returns how many. */
  retryFailed(applicationId: string): Promise<number>;
  /** The person's password or factors were reset: their applications should end the sessions. */
  signedOut(userId: string): Promise<void>;
  /** This session ended: tells the server of every application the person entered with it (back-channel logout). */
  sessionEnded(sid: string): Promise<void>;
  /** Sends everything due now. The loop calls it; tests call it directly. */
  flush(): Promise<void>;
  start(): void;
  stop(): Promise<void>;
}
