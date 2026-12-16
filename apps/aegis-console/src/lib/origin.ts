// Where a sign-in came from, in words: "Chrome no Windows · 203.0.113.7". The user agent is what the client says it is.

const BROWSERS: [RegExp, string][] = [
  [/\bEdg(A|iOS)?\//, "Edge"],
  [/\bOPR\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(Firefox|FxiOS)\//, "Firefox"],
  [/\b(Chrome|CriOS)\//, "Chrome"], // Brave and others say Chrome too
  [/\bVersion\/.*\bSafari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/\bWindows\b/, "Windows"],
  [/\bAndroid\b/, "Android"],
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bMac OS X\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];
const first = (list: [RegExp, string][], ua: string) => list.find(([re]) => re.test(ua))?.[1];

/** "Chrome no Windows"; a client that is no browser gives its own name ("curl/8.4.0"). */
export function deviceText(ua: string): string {
  const browser = first(BROWSERS, ua);
  const system = first(SYSTEMS, ua);
  if (browser) return system ? `${browser} no ${system}` : browser;
  return (ua.split(" ")[0] ?? "").slice(0, 40) || "navegador desconhecido";
}

/** The line under an event, or null for one that says nothing about it (metadata is free-form: checked here). */
export function originText(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const { ip, userAgent } = metadata as { ip?: unknown; userAgent?: unknown };
  const parts = [typeof userAgent === "string" ? deviceText(userAgent) : null, typeof ip === "string" ? ip : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
