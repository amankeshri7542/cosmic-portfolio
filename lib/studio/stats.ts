import "server-only";
import { sql } from "../db";
import { siteDay } from "./visits";

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];
export const LIST_LIMIT = 8;

export type DayPoint = { day: string; visitors: number; views: number };
export type Ranked = { key: string; visitors: number; views: number };
export type Overview = {
  today: string;
  range: Range;
  totals: { today: Totals; week: Totals; month: Totals };
  daily: DayPoint[];
  pages: Ranked[];
  referrers: Ranked[];
  countries: Ranked[];
  devices: Ranked[];
  events: { name: string; count: number; visitors: number }[];
  kiteRides: number;
  messages: { unread: number; total: number; latest: { id: number; name: string; preview: string; createdAt: string }[] };
  posts: { drafts: number; published: number };
};
type Totals = { visitors: number; views: number };

const minusDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

const sum = (points: DayPoint[]): Totals => points.reduce((t, p) => ({ visitors: t.visitors + p.visitors, views: t.views + p.views }), { visitors: 0, views: 0 });

/**
 * Everything the Overview shows, in a handful of bounded queries. Every query on portfolio_hits is limited
 * to a day range (the (day, visitor) index) and every list to LIST_LIMIT rows.
 * A "visitor" is one person on one day (India time), so over a week someone who came on two days counts twice.
 */
export async function overview(range: Range = 30, now = new Date()): Promise<Overview> {
  const today = siteDay(now);
  const span = Math.max(range, 30);
  const from = minusDays(today, span - 1);
  const listFrom = minusDays(today, range - 1);
  const db = sql();

  const [daily, pages, referrers, countries, devices, events, messageCounts, latest, posts] = await Promise.all([
    db<{ day: string; visitors: number; views: number }[]>`
      SELECT to_char(d, 'YYYY-MM-DD') AS day, coalesce(h.visitors, 0)::int AS visitors, coalesce(h.views, 0)::int AS views
      FROM generate_series(${from}::date, ${today}::date, interval '1 day') AS d
      LEFT JOIN (
        SELECT day, count(DISTINCT visitor) AS visitors, count(*) AS views
        FROM portfolio_hits WHERE day BETWEEN ${from}::date AND ${today}::date AND event IS NULL GROUP BY day
      ) h ON h.day = d::date
      ORDER BY d`,
    db<Ranked[]>`
      SELECT path AS key, count(DISTINCT (day, visitor))::int AS visitors, count(*)::int AS views
      FROM portfolio_hits WHERE day BETWEEN ${listFrom}::date AND ${today}::date AND event IS NULL
      GROUP BY path ORDER BY views DESC, path LIMIT ${LIST_LIMIT}`,
    db<Ranked[]>`
      SELECT referrer AS key, count(DISTINCT (day, visitor))::int AS visitors, count(*)::int AS views
      FROM portfolio_hits WHERE day BETWEEN ${listFrom}::date AND ${today}::date AND event IS NULL AND referrer IS NOT NULL
      GROUP BY referrer ORDER BY visitors DESC, referrer LIMIT ${LIST_LIMIT}`,
    db<Ranked[]>`
      SELECT coalesce(country, '') AS key, count(DISTINCT (day, visitor))::int AS visitors, count(*)::int AS views
      FROM portfolio_hits WHERE day BETWEEN ${listFrom}::date AND ${today}::date AND event IS NULL
      GROUP BY country ORDER BY visitors DESC, key LIMIT ${LIST_LIMIT}`,
    db<Ranked[]>`
      SELECT device AS key, count(DISTINCT (day, visitor))::int AS visitors, count(*)::int AS views
      FROM portfolio_hits WHERE day BETWEEN ${listFrom}::date AND ${today}::date AND event IS NULL
      GROUP BY device ORDER BY visitors DESC, key`,
    db<{ name: string; count: number; visitors: number }[]>`
      SELECT event AS name, count(*)::int AS count, count(DISTINCT (day, visitor))::int AS visitors
      FROM portfolio_hits WHERE event IS NOT NULL AND day BETWEEN ${listFrom}::date AND ${today}::date
      GROUP BY event ORDER BY count DESC, event LIMIT ${LIST_LIMIT}`,
    db<{ unread: number; total: number }[]>`
      SELECT count(*) FILTER (WHERE read_at IS NULL)::int AS unread, count(*)::int AS total
      FROM portfolio_contact_messages WHERE status <> 'spam'`,
    db<{ id: string; name: string | null; message: string | null; created_at: Date }[]>`
      SELECT id, name, left(message, 160) AS message, created_at FROM portfolio_contact_messages
      WHERE status <> 'spam' AND read_at IS NULL ORDER BY id DESC LIMIT 3`,
    db<{ drafts: number; published: number }[]>`
      SELECT count(*) FILTER (WHERE published IS NULL)::int AS drafts, count(*) FILTER (WHERE published IS NOT NULL)::int AS published
      FROM portfolio_posts WHERE deleted_at IS NULL`,
  ]);

  const points = daily.map((d) => ({ day: d.day, visitors: d.visitors, views: d.views }));
  return {
    today,
    range,
    totals: { today: sum(points.slice(-1)), week: sum(points.slice(-7)), month: sum(points.slice(-30)) },
    daily: points.slice(-range),
    pages: [...pages],
    referrers: [...referrers],
    countries: [...countries],
    devices: [...devices],
    events: [...events],
    kiteRides: events.find((e) => e.name === "kite_open")?.count ?? 0,
    messages: {
      unread: messageCounts[0].unread,
      total: messageCounts[0].total,
      latest: latest.map((m) => ({ id: Number(m.id), name: m.name ?? "", preview: (m.message ?? "").replace(/\s+/g, " "), createdAt: m.created_at.toISOString() })),
    },
    posts: posts[0],
  };
}

export function parseRange(value: string | null): Range {
  const n = Number(value);
  return (RANGES as readonly number[]).includes(n) ? (n as Range) : 30;
}
