// Pure rules for counting visitors without cookies. No I/O here, so every rule is unit-tested directly.
import { createHmac, randomBytes } from "node:crypto";

export type Device = "mobile" | "tablet" | "desktop";

export const MAX_PATH = 200;
export const MAX_REFERRER = 100;

/** Paths that are never counted: the private desk, previews, APIs and framework internals. */
const PRIVATE_PREFIXES = ["/write", "/preview", "/api", "/_next", "/_vercel"];

/**
 * A page path as it may be stored: starts with "/", no query or fragment, a conservative character set,
 * no dot segments, at most 200 characters, no trailing slash (except the root). Anything else is dropped.
 */
export function cleanPath(input: unknown): string | null {
  if (typeof input !== "string" || input.length === 0 || input.length > 2 * MAX_PATH) return null;
  let path = input.split(/[?#]/, 1)[0];
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/";
  if (path.length > MAX_PATH) return null;
  if (!/^\/[A-Za-z0-9\-._~%/]*$/.test(path)) return null;
  if (/(^|\/)\.\.?(\/|$)/.test(path) || path.includes("//")) return null;
  if (/%(?![0-9A-Fa-f]{2})/.test(path)) return null;
  const lower = path.toLowerCase();
  if (PRIVATE_PREFIXES.some((p) => lower === p || lower.startsWith(`${p}/`))) return null;
  return path;
}

/** Named events: lowercase snake case, up to 32 characters ("kite_open"). */
export function cleanEvent(input: unknown): string | null {
  return typeof input === "string" && /^[a-z][a-z0-9_]{0,31}$/.test(input) ? input : null;
}

/** The referring site's host name, only when it is another site. "www." is dropped. */
export function referrerHost(input: unknown, ownHost: string): string | null {
  if (typeof input !== "string" || input.length === 0 || input.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  const own = ownHost.toLowerCase().split(":")[0].replace(/^www\./, "");
  if (!host || host === own || host.length > MAX_REFERRER) return null;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(host)) return null;
  if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return null; // never store an address
  return host;
}

/** Two-letter country code from Vercel's geolocation header, or null. */
export function cleanCountry(input: string | null): string | null {
  const c = (input ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
}

/** Coarse device class from the user agent (and the client-hint header when present). */
export function deviceClass(userAgent: string, mobileHint?: string | null): Device {
  if (/iPad|Tablet|PlayBook|Silk|Kindle|SM-T\d|Nexus (7|9|10)/i.test(userAgent)) return "tablet";
  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return "tablet";
  if (mobileHint === "?1") return "mobile";
  if (/Mobi|iPhone|iPod|Android|Windows Phone|Opera Mini|IEMobile/i.test(userAgent)) return "mobile";
  return "desktop";
}

// Crawlers, link previewers, monitors, headless browsers and HTTP libraries.
const BOT =
  /bot\b|bot\/|crawl|spider|slurp|scrape|archiver|facebookexternalhit|facebookcatalog|meta-externalagent|embedly|preview|whatsapp|skype|vkshare|quora link|bitly|flipboard|nuzzel|mastodon|bluesky|cardyb|slack|headless|phantomjs|puppeteer|playwright|selenium|webdriver|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|site24x7|checkly|curl|wget|httpie|python|aiohttp|httpx|go-http-client|java\/|okhttp|libwww|perl\/|ruby|php\/|node-fetch|undici|axios|postman|insomnia|feedfetcher|validator|w3c|chatgpt|gptbot|claude|anthropic|perplexity|bytespider|google-|apis-google|mediapartners|adsbot|ia_archiver|semrush|ahrefs|mj12|dataforseo|ccbot/i;

/** True for anything that is not a person in a browser. An empty or very short user agent counts as a bot. */
export function isBot(userAgent: string | null): boolean {
  const ua = (userAgent ?? "").trim();
  if (ua.length < 20 || ua.length > 1000) return true;
  if (!/Mozilla\/|Opera\//.test(ua)) return true;
  return BOT.test(ua);
}

/** Prefetch and prerender requests are not views. */
export function isPrefetch(headers: Headers): boolean {
  const purpose = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""} ${headers.get("x-purpose") ?? ""} ${headers.get("x-moz") ?? ""}`.toLowerCase();
  return /prefetch|prerender|preview/.test(purpose);
}

/** Do Not Track or Global Privacy Control. */
export function optedOut(headers: Headers): boolean {
  return headers.get("dnt")?.trim() === "1" || headers.get("sec-gpc")?.trim() === "1";
}

/** Days are the owner's days: India time. India has no daylight saving, so a fixed offset is exact. */
export const SITE_TIME_ZONE = "Asia/Kolkata";
export const SITE_UTC_OFFSET_MINUTES = 330; // +05:30

/** YYYY-MM-DD: the calendar day in India at `now`. */
export const siteDay = (now: Date = new Date()) => new Date(now.getTime() + SITE_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);

let processSecret: string | null = null;

/** CONTACT_SECRET, then EDITOR_PASSWORD_HASH, then a random value that lives as long as this process. */
export function visitSecret(env: Record<string, string | undefined> = process.env): string {
  if (env.CONTACT_SECRET) return env.CONTACT_SECRET;
  if (env.EDITOR_PASSWORD_HASH) return env.EDITOR_PASSWORD_HASH;
  processSecret ??= randomBytes(32).toString("hex");
  return processSecret;
}

/**
 * The daily visitor key: HMAC-SHA256 over (day in India, IP, user agent), truncated to 64 bits. The day is part
 * of the input, so the same person gets an unrelated key tomorrow and visits cannot be linked across days.
 */
export function visitorHash(day: string, ip: string, userAgent: string, secret = visitSecret()): string {
  return createHmac("sha256", `visits:${secret}`).update(`${day}\n${ip}\n${userAgent}`).digest("hex").slice(0, 16);
}

/** A key for the per-address rate limit only (never stored). */
export function addressKey(day: string, ip: string, secret = visitSecret()): string {
  return createHmac("sha256", `visits-ip:${secret}`).update(`${day}\n${ip}`).digest("hex").slice(0, 16);
}

export type HitBody = { path: string; event: string | null; referrer: string | null };

/** Parses the beacon's tiny JSON body: { p: path, r?: referrer, e?: event }. Returns null for anything else. */
export function parseHitBody(text: string, ownHost: string): HitBody | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => k !== "p" && k !== "r" && k !== "e")) return null;
  const path = cleanPath(b.p);
  if (!path) return null;
  let event: string | null = null;
  if (b.e !== undefined && b.e !== null) {
    event = cleanEvent(b.e);
    if (!event) return null;
  }
  return { path, event, referrer: event ? null : referrerHost(b.r, ownHost) };
}
