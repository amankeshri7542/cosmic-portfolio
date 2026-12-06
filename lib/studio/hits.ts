import "server-only";
import { hasDatabase, sql } from "../db";
import { checkOrigin, editorConfigured, requireEditor, sessionCookieName } from "../editor/auth";
import { isMissingSchema, studioReady } from "./setup";
import { addressKey, cleanCountry, deviceClass, isBot, isPrefetch, optedOut, parseHitBody, siteDay, visitorHash } from "./visits";

export const MAX_BODY_BYTES = 1024;
/** Per visitor (daily key) per day (India time): far above any real reading session. */
export const PER_VISITOR_PER_DAY = 300;
/** Per address, per process, per 10 minutes: stops one machine rotating user agents to mint new visitors. */
export const PER_ADDRESS_PER_WINDOW = 90;
const ADDRESS_WINDOW_MS = 10 * 60 * 1000;
const ADDRESS_MAP_CAP = 5_000;
/** Site-wide ceiling per day (India time); beyond it nothing more is stored until tomorrow. */
export const PER_DAY_TOTAL = 50_000;
export const RETENTION_DAYS = 400;
const PRUNE_EVERY_MS = 6 * 60 * 60 * 1000;

export type HitOutcome =
  | "stored"
  | "off"
  | "bad_origin"
  | "bad_body"
  | "bot"
  | "prefetch"
  | "opted_out"
  | "owner"
  | "rate_limited"
  | "capped"
  | "error";

const addresses = new Map<string, { n: number; start: number }>();
let dayTotal: { day: string; n: number; at: number } | null = null;
let lastPrune = 0;

/** Test hook: forget in-process counters. */
export function resetHitLimits() {
  addresses.clear();
  dayTotal = null;
  lastPrune = 0;
}

function clientIp(request: Request) {
  return request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

function ownHost(request: Request) {
  return request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host") || new URL(request.url).host;
}

async function readSmallBody(request: Request): Promise<string | null> {
  const type = request.headers.get("content-type") ?? "";
  if (type && !/^(text\/plain|application\/json)\b/i.test(type)) return null;
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

function overAddressLimit(key: string, now: number) {
  if (addresses.size > ADDRESS_MAP_CAP) addresses.clear();
  const entry = addresses.get(key);
  if (!entry || now - entry.start > ADDRESS_WINDOW_MS) {
    addresses.set(key, { n: 1, start: now });
    return false;
  }
  entry.n += 1;
  return entry.n > PER_ADDRESS_PER_WINDOW;
}

async function overDailyTotal(day: string, now: number) {
  if (!dayTotal || dayTotal.day !== day || now - dayTotal.at > 60_000) {
    const [{ n }] = await sql()<{ n: number }[]>`SELECT count(*)::int AS n FROM portfolio_hits WHERE day = ${day}`;
    dayTotal = { day, n, at: now };
  }
  return dayTotal.n >= PER_DAY_TOTAL;
}

async function isOwner(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  if (!cookie.includes(`${sessionCookieName()}=`) || !editorConfigured()) return false;
  return !((await requireEditor(request)) instanceof Response);
}

/**
 * Decides whether a beacon is a countable view and stores it. Never throws: the route answers 204 whatever
 * happens, so this only reports what it did (for tests and nothing else).
 */
export async function recordHit(request: Request, now = new Date()): Promise<HitOutcome> {
  try {
    if (!hasDatabase()) return "off";
    if (checkOrigin(request)) return "bad_origin";
    const ua = request.headers.get("user-agent") ?? "";
    if (isBot(ua)) return "bot";
    if (isPrefetch(request.headers)) return "prefetch";
    if (optedOut(request.headers)) return "opted_out";

    const text = await readSmallBody(request);
    const body = text === null ? null : parseHitBody(text, ownHost(request));
    if (!body) return "bad_body";

    if (!(await studioReady())) return "off";
    if (await isOwner(request)) return "owner";

    const day = siteDay(now);
    const ip = clientIp(request);
    if (overAddressLimit(addressKey(day, ip), now.getTime())) return "rate_limited";
    if (await overDailyTotal(day, now.getTime())) return "capped";

    const visitor = visitorHash(day, ip, ua);
    const device = deviceClass(ua, request.headers.get("sec-ch-ua-mobile"));
    const country = cleanCountry(request.headers.get("x-vercel-ip-country"));
    const inserted = await sql()`
      INSERT INTO portfolio_hits (day, at, path, event, referrer, country, device, visitor)
      SELECT ${day}::date, ${now}, ${body.path}, ${body.event}, ${body.referrer}, ${country}, ${device}, ${visitor}
      WHERE (SELECT count(*) FROM portfolio_hits WHERE day = ${day}::date AND visitor = ${visitor}) < ${PER_VISITOR_PER_DAY}`;
    if (inserted.count === 0) return "rate_limited";
    if (dayTotal) dayTotal.n += 1;

    if (now.getTime() - lastPrune > PRUNE_EVERY_MS) {
      lastPrune = now.getTime();
      await sql()`DELETE FROM portfolio_hits WHERE day < (${day}::date - ${RETENTION_DAYS}::int)`;
    }
    return "stored";
  } catch (error) {
    if (!isMissingSchema(error)) console.error("[hit]", (error as Error)?.message ?? error);
    return "error";
  }
}
