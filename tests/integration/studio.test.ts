import { access, unlink } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "@/lib/db";
import { POST as sessionPost } from "@/app/api/editor/session/route";
import { POST as hitPost, GET as hitGet } from "@/app/api/hit/route";
import { GET as overviewGet } from "@/app/api/studio/overview/route";
import { GET as setupGet, POST as setupPost } from "@/app/api/studio/setup/route";
import { GET as messagesGet } from "@/app/api/studio/messages/route";
import { GET as messageGet, PATCH as messagePatch, DELETE as messageDelete } from "@/app/api/studio/messages/[id]/route";
import { GET as settingsGet, PUT as settingsPut } from "@/app/api/studio/settings/route";
import { POST as resumePost, DELETE as resumeDelete } from "@/app/api/studio/resume/route";
import { DELETE as sessionsDelete } from "@/app/api/studio/sessions/route";
import { GET as resumePdf } from "@/app/(site)/resume.pdf/route";
import { PER_ADDRESS_PER_WINDOW, PER_VISITOR_PER_DAY, recordHit, resetHitLimits } from "@/lib/studio/hits";
import { getSiteSettings, MAX_RESUME_BYTES } from "@/lib/studio/settings";
import { resetStudioReady, studioReady } from "@/lib/studio/setup";
import { STUDIO_MIGRATION } from "@/lib/studio/schema";
import { visitorHash } from "@/lib/studio/visits";
import { LOCAL_DIR } from "@/lib/editor/media";
import { revalidated } from "../mocks/next-cache";
import { BROWSER_UA, configureEditor, ORIGIN, request, resetDb, TEST_PASSWORD } from "../helpers";

vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));

const NOW = new Date("2026-12-06T10:00:00Z");
const files: string[] = [];

async function signIn() {
  const res = await sessionPost(request("/api/editor/session", { method: "POST", body: { password: TEST_PASSWORD } }));
  expect(res.status).toBe(200);
  return res.headers.get("set-cookie")!.split(";")[0];
}

/** A beacon as a browser on this site sends it (text/plain body, same origin). */
function beacon(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/hit`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "text/plain;charset=UTF-8", "user-agent": BROWSER_UA, "x-forwarded-for": "203.0.113.5", "sec-fetch-site": "same-origin", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const hits = () => sql()<{ day: string; path: string; event: string | null; referrer: string | null; country: string | null; device: string; visitor: string }[]>`
  SELECT to_char(day, 'YYYY-MM-DD') AS day, path, event, referrer, country, device, visitor FROM portfolio_hits ORDER BY id`;

function pdf(extra = "") {
  return Buffer.from(`%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n${extra}%%EOF\n`);
}

function upload(bytes: Buffer, cookie: string, name = "Aman Keshri CV.pdf", type = "application/pdf") {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], name, { type }));
  // Build the multipart body up front so the request carries a Content-Length, as browsers send it.
  const probe = new Request(`${ORIGIN}/x`, { method: "POST", body: form });
  return probe.arrayBuffer().then((buf) =>
    new Request(`${ORIGIN}/api/studio/resume`, {
      method: "POST",
      headers: { origin: ORIGIN, cookie, "content-type": probe.headers.get("content-type")!, "content-length": String(buf.byteLength) },
      body: buf,
    }),
  );
}

async function dropStudio() {
  await sql()`DROP TABLE IF EXISTS portfolio_hits`;
  await sql()`DROP TABLE IF EXISTS portfolio_settings`;
  await sql()`DROP INDEX IF EXISTS portfolio_contact_messages_unread_idx`;
  await sql()`ALTER TABLE portfolio_contact_messages DROP COLUMN IF EXISTS read_at`;
  await sql()`DELETE FROM schema_migrations WHERE name = ${STUDIO_MIGRATION}`;
  resetStudioReady();
}

beforeEach(async () => {
  resetStudioReady();
  await resetDb();
  await configureEditor();
  resetHitLimits();
});

afterAll(async () => {
  // Leave the test database migrated, whatever happened above.
  const { applyStudioSetup } = await import("@/lib/studio/setup");
  await applyStudioSetup();
  await Promise.all(files.map((f) => unlink(f).catch(() => {})));
});

describe("visitor beacon", () => {
  it("answers 204 to everything, with no body", async () => {
    for (const req of [beacon({ p: "/" }), beacon("garbage"), beacon({ p: "/" }, { "user-agent": "curl/8" }), new Request(`${ORIGIN}/api/hit`, { method: "POST" })]) {
      const res = await hitPost(req);
      expect(res.status).toBe(204);
      expect(await res.text()).toBe("");
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect((await hitGet()).status).toBe(204);
  });

  it("stores only day, path, external referrer host, country, device class, event and a daily key", async () => {
    expect(await recordHit(beacon({ p: "/blogs/aws-db?utm=1", r: "https://www.google.com/search?q=x" }, { "x-vercel-ip-country": "in" }), NOW)).toBe("stored");
    expect(await recordHit(beacon({ p: "/", e: "kite_open" }), NOW)).toBe("stored");
    const rows = await hits();
    expect(rows).toEqual([
      { day: "2026-12-06", path: "/blogs/aws-db", event: null, referrer: "google.com", country: "IN", device: "desktop", visitor: visitorHash("2026-12-06", "203.0.113.5", BROWSER_UA) },
      { day: "2026-12-06", path: "/", event: "kite_open", referrer: null, country: null, device: "desktop", visitor: rows[0].visitor },
    ]);
    const columns = await sql()<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_name = 'portfolio_hits' ORDER BY ordinal_position`;
    expect(columns.map((c) => c.column_name)).toEqual(["id", "day", "at", "path", "event", "referrer", "country", "device", "visitor"]);
    const raw = JSON.stringify(await sql()`SELECT * FROM portfolio_hits`);
    expect(raw).not.toContain("203.0.113.5");
    expect(raw).not.toContain("Chrome");
  });

  it("gives the same person a different key tomorrow", async () => {
    await recordHit(beacon({ p: "/" }), NOW);
    await recordHit(beacon({ p: "/" }), new Date("2026-12-07T10:00:00Z"));
    const [a, b] = await hits();
    expect(a.visitor).not.toBe(b.visitor);
  });

  it("files a visit under the owner's day in India, not the UTC day", async () => {
    // 6 Dec 19:00 UTC is 7 Dec 00:30 in India.
    await recordHit(beacon({ p: "/" }), new Date("2026-12-06T19:00:00Z"));
    const [row] = await hits();
    expect(row.day).toBe("2026-12-07");
    expect(row.visitor).toBe(visitorHash("2026-12-07", "203.0.113.5", BROWSER_UA));
  });

  it("ignores bots, prefetches, Do Not Track, Global Privacy Control, other origins and malformed bodies", async () => {
    const cases: [Request, string][] = [
      [beacon({ p: "/" }, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }), "bot"],
      [beacon({ p: "/" }, { "user-agent": "" }), "bot"],
      [beacon({ p: "/" }, { "sec-purpose": "prefetch;prerender" }), "prefetch"],
      [beacon({ p: "/" }, { purpose: "prefetch" }), "prefetch"],
      [beacon({ p: "/" }, { dnt: "1" }), "opted_out"],
      [beacon({ p: "/" }, { "sec-gpc": "1" }), "opted_out"],
      [beacon({ p: "/" }, { origin: "https://evil.example" }), "bad_origin"],
      [beacon({ p: "/" }, { "sec-fetch-site": "cross-site" }), "bad_origin"],
      [beacon({ p: "/write" }), "bad_body"],
      [beacon({ p: "/", e: "DROP TABLE" }), "bad_body"],
      [beacon({ p: "/", extra: 1 }), "bad_body"],
      [beacon({ p: "/", r: "x".repeat(2000) }), "bad_body"],
      [beacon({ p: "/" }, { "content-type": "multipart/form-data" }), "bad_body"],
    ];
    for (const [req, outcome] of cases) expect(await recordHit(req, NOW)).toBe(outcome);
    expect(await hits()).toEqual([]);
  });

  it("does not count the owner", async () => {
    const cookie = await signIn();
    expect(await recordHit(beacon({ p: "/" }, { cookie }), NOW)).toBe("owner");
    // A stale or forged editor cookie is just a visitor.
    expect(await recordHit(beacon({ p: "/" }, { cookie: `ak_editor=${"0".repeat(64)}` }), NOW)).toBe("stored");
    expect(await hits()).toHaveLength(1);
  });

  it("limits each address per window and each visitor per day", async () => {
    for (let i = 0; i < PER_ADDRESS_PER_WINDOW; i++) {
      expect(await recordHit(beacon({ p: "/" }, { "user-agent": `${BROWSER_UA} v${i}` }), NOW)).toBe("stored");
    }
    expect(await recordHit(beacon({ p: "/" }, { "user-agent": `${BROWSER_UA} again` }), NOW)).toBe("rate_limited");

    resetHitLimits();
    const visitor = visitorHash("2026-12-06", "198.51.100.7", BROWSER_UA);
    await sql()`INSERT INTO portfolio_hits (day, path, device, visitor) SELECT '2026-12-06', '/', 'desktop', ${visitor} FROM generate_series(1, ${PER_VISITOR_PER_DAY})`;
    expect(await recordHit(beacon({ p: "/" }, { "x-forwarded-for": "198.51.100.7" }), NOW)).toBe("rate_limited");
    expect(await recordHit(beacon({ p: "/" }, { "x-forwarded-for": "198.51.100.8" }), NOW)).toBe("stored");
  });

  it("deletes rows older than 400 days as it goes", async () => {
    await sql()`INSERT INTO portfolio_hits (day, path, device, visitor) VALUES ('2025-10-01', '/', 'desktop', 'aaaaaaaaaaaaaaaa'), ('2025-11-10', '/', 'desktop', 'bbbbbbbbbbbbbbbb')`;
    expect(await recordHit(beacon({ p: "/" }), NOW)).toBe("stored");
    expect((await hits()).map((h) => h.day)).toEqual(["2025-11-10", "2026-12-06"]);
  });
});

describe("dashboard authorisation", () => {
  const ctx = { params: Promise.resolve({ id: "1" }) };
  const reads = [
    () => overviewGet(request("/api/studio/overview")),
    () => setupGet(request("/api/studio/setup")),
    () => messagesGet(request("/api/studio/messages")),
    () => messageGet(request("/api/studio/messages/1"), ctx),
    () => settingsGet(request("/api/studio/settings")),
  ];
  const writes = (headers: Record<string, string>, cookie?: string) => [
    () => setupPost(request("/api/studio/setup", { method: "POST", body: {}, headers, cookie })),
    () => messagePatch(request("/api/studio/messages/1", { method: "PATCH", body: { read: true }, headers, cookie }), ctx),
    () => messageDelete(request("/api/studio/messages/1", { method: "DELETE", headers, cookie }), ctx),
    () => settingsPut(request("/api/studio/settings", { method: "PUT", body: { availability: { state: "closed" } }, headers, cookie })),
    () => resumeDelete(request("/api/studio/resume", { method: "DELETE", headers, cookie })),
    () => resumePost(request("/api/studio/resume", { method: "POST", body: {}, headers, cookie })),
    () => sessionsDelete(request("/api/studio/sessions", { method: "DELETE", headers, cookie })),
  ];

  it("401 for every endpoint without a session", async () => {
    for (const call of [...reads, ...writes({})]) expect((await call()).status).toBe(401);
  });

  it("403 for every write from another origin, even with a session", async () => {
    const cookie = await signIn();
    for (const call of writes({ origin: "https://evil.example" }, cookie)) expect((await call()).status).toBe(403);
    for (const call of writes({ "sec-fetch-site": "cross-site" }, cookie)) expect((await call()).status).toBe(403);
    expect(await sql()`SELECT 1 FROM portfolio_settings`).toHaveLength(0);
  });

  it("503 when the editor is not configured", async () => {
    delete process.env.EDITOR_PASSWORD_HASH;
    for (const call of reads) expect((await call()).status).toBe(503);
  });

  it("sign out everywhere keeps only this session", async () => {
    const mine = await signIn();
    const other = await signIn();
    const res = await sessionsDelete(request("/api/studio/sessions", { method: "DELETE", cookie: mine }));
    expect(await res.json()).toEqual({ signedOut: 1 });
    expect((await overviewGet(request("/api/studio/overview", { cookie: other }))).status).toBe(401);
    expect((await overviewGet(request("/api/studio/overview", { cookie: mine }))).status).toBe(200);
  });
});

describe("overview", () => {
  it("reads well on day one", async () => {
    const cookie = await signIn();
    const body = await (await overviewGet(request("/api/studio/overview", { cookie }))).json();
    expect(body.setup).toMatchObject({ ready: true, recorded: true });
    expect(body.data.totals).toEqual({ today: { visitors: 0, views: 0 }, week: { visitors: 0, views: 0 }, month: { visitors: 0, views: 0 } });
    expect(body.data.daily).toHaveLength(30);
    expect(body.data.pages).toEqual([]);
    expect(body.data.messages).toEqual({ unread: 0, total: 0, latest: [] });
    expect(body.data.posts).toEqual({ drafts: 0, published: 0 });
  });

  it("counts visitors per day, views, pages, referrers, countries, devices and kite rides", async () => {
    const now = new Date();
    const mobile = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    await recordHit(beacon({ p: "/", r: "https://news.ycombinator.com/item?id=1" }, { "x-vercel-ip-country": "IN" }), now);
    await recordHit(beacon({ p: "/blogs/aws-db" }, { "x-vercel-ip-country": "IN" }), now);
    await recordHit(beacon({ p: "/", e: "kite_open" }), now);
    await recordHit(beacon({ p: "/" }, { "user-agent": mobile, "x-forwarded-for": "198.51.100.1", "x-vercel-ip-country": "DE" }), now);
    const yesterday = new Date(now.getTime() - 86_400_000);
    await recordHit(beacon({ p: "/work" }), yesterday);
    await sql()`INSERT INTO portfolio_contact_messages (name, email, message, status) VALUES ('Ada', 'ada@example.com', 'Hello there, a project?', 'sent'), ('Spam', 's@example.com', 'buy now buy now', 'spam')`;

    const cookie = await signIn();
    const { data } = await (await overviewGet(request("/api/studio/overview?range=7", { cookie }))).json();
    expect(data.range).toBe(7);
    expect(data.daily).toHaveLength(7);
    expect(data.totals.today).toEqual({ visitors: 2, views: 3 });
    expect(data.totals.week).toEqual({ visitors: 3, views: 4 });
    expect(data.pages[0]).toEqual({ key: "/", visitors: 2, views: 2 });
    expect(data.referrers).toEqual([{ key: "news.ycombinator.com", visitors: 1, views: 1 }]);
    expect(data.countries).toEqual(expect.arrayContaining([{ key: "IN", visitors: 1, views: 2 }, { key: "DE", visitors: 1, views: 1 }]));
    expect(data.devices).toEqual(expect.arrayContaining([{ key: "mobile", visitors: 1, views: 1 }]));
    expect(data.kiteRides).toBe(1);
    expect(data.messages).toMatchObject({ unread: 1, total: 1 });
    expect(data.messages.latest[0]).toMatchObject({ name: "Ada" });
  });
});

describe("messages", () => {
  async function seed() {
    const rows = await sql()<{ id: string }[]>`
      INSERT INTO portfolio_contact_messages (name, email, message, status, error, created_at) VALUES
        ('First', 'first@example.com', 'The first message, oldest.', 'sent', NULL, now() - interval '2 days'),
        ('Second', 'second@example.com', 'Second message, mail failed.', 'failed', 'mail_not_configured', now() - interval '1 day'),
        ('Third', 'third@example.com', 'Third and newest message.', 'queued', 'held: hourly email cap', now()),
        ('Junk', 'junk@example.com', 'spam spam spam', 'spam', NULL, now())
      RETURNING id`;
    return rows.map((r) => Number(r.id));
  }

  it("lists newest first without spam, opens, marks read and unread, and deletes", async () => {
    const [first, second, third, junk] = await seed();
    const cookie = await signIn();
    const list = await (await messagesGet(request("/api/studio/messages", { cookie }))).json();
    expect(list.messages.map((m: { id: number }) => m.id)).toEqual([third, second, first]);
    expect(list.counts).toEqual({ unread: 3, total: 3, spam: 1 });
    expect(list.messages[0]).toMatchObject({ read: false, delivery: "Not emailed: the hourly email limit was reached" });
    expect(list.messages[1].delivery).toBe("Email failed: mail_not_configured");
    expect(list.messages[2].delivery).toBe("Emailed to you");

    const spam = await (await messagesGet(request("/api/studio/messages?spam=1", { cookie }))).json();
    expect(spam.messages.map((m: { id: number }) => m.id)).toEqual([junk]);

    const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
    const opened = await (await messageGet(request(`/api/studio/messages/${second}`, { cookie }), ctx(second))).json();
    expect(opened.message).toMatchObject({ id: second, name: "Second", email: "second@example.com", message: "Second message, mail failed.", read: false });

    const read = await messagePatch(request(`/api/studio/messages/${second}`, { method: "PATCH", body: { read: true }, cookie }), ctx(second));
    expect((await read.json()).message.read).toBe(true);
    expect((await (await messagesGet(request("/api/studio/messages", { cookie }))).json()).counts.unread).toBe(2);
    const unread = await messagePatch(request(`/api/studio/messages/${second}`, { method: "PATCH", body: { read: false }, cookie }), ctx(second));
    expect((await unread.json()).message.read).toBe(false);
    expect((await messagePatch(request(`/api/studio/messages/${second}`, { method: "PATCH", body: { read: "yes" }, cookie }), ctx(second))).status).toBe(400);

    expect((await messageDelete(request(`/api/studio/messages/${first}`, { method: "DELETE", cookie }), ctx(first))).status).toBe(200);
    expect((await messageDelete(request(`/api/studio/messages/${first}`, { method: "DELETE", cookie }), ctx(first))).status).toBe(404);
    for (const bad of ["0", "-1", "abc", "1e3", "99999999999999999999", "1;DROP TABLE x"]) {
      expect((await messageGet(request(`/api/studio/messages/x`, { cookie }), ctx(bad))).status).toBe(404);
    }
  });

  it("pages through a long inbox", async () => {
    await sql()`INSERT INTO portfolio_contact_messages (name, email, message, status) SELECT 'P' || g, 'p@example.com', 'message number ' || g, 'sent' FROM generate_series(1, 55) g`;
    const cookie = await signIn();
    const page1 = await (await messagesGet(request("/api/studio/messages", { cookie }))).json();
    expect(page1.messages).toHaveLength(50);
    expect(page1.more).toBe(true);
    const last = page1.messages.at(-1).id;
    const page2 = await (await messagesGet(request(`/api/studio/messages?before=${last}`, { cookie }))).json();
    expect(page2.messages).toHaveLength(5);
    expect(page2.more).toBe(false);
  });

  it("stores a message sent through the public form as unread", async () => {
    const { POST: contactPost } = await import("@/app/api/contact/route");
    const { issueContactToken } = await import("@/lib/contact");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await contactPost(request("/api/contact", { method: "POST", body: { name: "Grace", email: "grace@example.com", message: "Would you build a dashboard for us?", company: "", t: issueContactToken(Date.now() - 10_000) } }));
    expect(res.status).toBe(200);
    const cookie = await signIn();
    const list = await (await messagesGet(request("/api/studio/messages", { cookie }))).json();
    expect(list.messages[0]).toMatchObject({ name: "Grace", read: false, delivery: "Emailed to you" });
  });
});

describe("site settings", () => {
  it("round-trips availability and revalidates the public cache", async () => {
    const cookie = await signIn();
    expect((await getSiteSettings()).availability).toEqual({ state: "open", note: "" });
    const put = await settingsPut(request("/api/studio/settings", { method: "PUT", body: { availability: { state: "closed", note: "Back in March." } }, cookie }));
    expect(put.status).toBe(200);
    expect(revalidated).toContain("site-settings");
    expect((await getSiteSettings()).availability).toEqual({ state: "closed", note: "Back in March." });
    const got = await (await settingsGet(request("/api/studio/settings", { cookie }))).json();
    expect(got.settings.availability).toEqual({ state: "closed", note: "Back in March." });
    expect(got.status).toMatchObject({ storage: "local", email: "log" });
    expect(JSON.stringify(got)).not.toMatch(/postgres:|secret|HASH|scrypt/i);

    for (const bad of [{}, { availability: { state: "maybe" } }, { availability: { state: "open", note: "x".repeat(200) } }]) {
      expect((await settingsPut(request("/api/studio/settings", { method: "PUT", body: bad, cookie }))).status).toBe(400);
    }
  });
});

describe("résumé PDF", () => {
  it("accepts a PDF, replaces the old file, serves /resume.pdf, and removes it", async () => {
    const cookie = await signIn();
    expect((await resumePdf()).status).toBe(404);

    const first = await resumePost(await upload(pdf(), cookie));
    expect(first.status).toBe(201);
    const { resume } = await first.json();
    expect(resume).toMatchObject({ name: "aman-keshri-cv.pdf", bytes: pdf().length });
    expect(resume.url).toMatch(/^\/uploads-dev\/resume-[a-f0-9]{12}\.pdf$/);
    const firstFile = path.join(LOCAL_DIR, resume.url.slice("/uploads-dev/".length));
    files.push(firstFile);
    await access(firstFile);
    expect(revalidated).toContain("site-settings");

    const redirect = await resumePdf();
    expect(redirect.status).toBe(307);
    expect(redirect.headers.get("location")).toBe(resume.url);

    const second = await (await resumePost(await upload(pdf("% second\n"), cookie))).json();
    files.push(path.join(LOCAL_DIR, second.resume.url.slice("/uploads-dev/".length)));
    await expect(access(firstFile)).rejects.toThrow();
    expect((await resumePdf()).headers.get("location")).toBe(second.resume.url);

    const removed = await resumeDelete(request("/api/studio/resume", { method: "DELETE", cookie }));
    expect(await removed.json()).toEqual({ removed: true });
    expect((await resumePdf()).status).toBe(404);
    expect((await getSiteSettings()).resume).toBeNull();
  });

  it("rejects files that are not PDFs, empty files and files over the cap", async () => {
    const cookie = await signIn();
    const html = await resumePost(await upload(Buffer.from("<html><script>alert(1)</script></html>"), cookie, "cv.pdf"));
    expect(html.status).toBe(422);
    expect((await html.json()).error).toBe("not_a_pdf");
    const png = await resumePost(await upload(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), cookie, "cv.pdf", "application/pdf"));
    expect(png.status).toBe(422);
    expect((await resumePost(await upload(Buffer.alloc(0), cookie))).status).toBe(422);
    const big = Buffer.concat([pdf(), Buffer.alloc(MAX_RESUME_BYTES)]);
    expect((await resumePost(await upload(big, cookie))).status).toBe(413);
    expect((await resumePost(request("/api/studio/resume", { method: "POST", body: { file: "x" }, cookie }))).status).toBe(415);
    expect(await sql()`SELECT 1 FROM portfolio_settings WHERE key = 'resume'`).toHaveLength(0);
  });
});

describe("setup", () => {
  it("before setup every public path behaves as if the feature were off; setup applies 0002 once", async () => {
    await dropStudio();
    expect(await studioReady()).toBe(false);

    // Public paths: nothing breaks, nothing is stored.
    const res = await hitPost(beacon({ p: "/" }));
    expect(res.status).toBe(204);
    expect(await recordHit(beacon({ p: "/" }), NOW)).toBe("off");
    expect(await getSiteSettings()).toEqual({ availability: { state: "open", note: "" }, resume: null });
    expect((await resumePdf()).status).toBe(404);

    // The dashboard shows the setup panel.
    const cookie = await signIn();
    const overview = await (await overviewGet(request("/api/studio/overview", { cookie }))).json();
    expect(overview).toEqual({ setup: { database: true, ready: false, recorded: false, migration: STUDIO_MIGRATION }, data: null });
    expect((await messagesGet(request("/api/studio/messages", { cookie }))).status).toBe(409);
    expect((await settingsPut(request("/api/studio/settings", { method: "PUT", body: { availability: { state: "closed" } }, cookie }))).status).toBe(409);

    // Finish setup.
    const applied = await setupPost(request("/api/studio/setup", { method: "POST", body: {}, cookie }));
    expect(applied.status).toBe(200);
    expect(await applied.json()).toEqual({ applied: true, setup: { database: true, ready: true, recorded: true, migration: STUDIO_MIGRATION } });
    expect(await sql()`SELECT name FROM schema_migrations WHERE name = ${STUDIO_MIGRATION}`).toHaveLength(1);
    expect(await (await setupPost(request("/api/studio/setup", { method: "POST", body: {}, cookie }))).json()).toMatchObject({ applied: false });
    expect(await recordHit(beacon({ p: "/" }), NOW)).toBe("stored");
  });

  it("repairs a half-applied state without recording the migration twice", async () => {
    await sql()`DROP TABLE IF EXISTS portfolio_settings`;
    resetStudioReady();
    const cookie = await signIn();
    expect((await (await setupGet(request("/api/studio/setup", { cookie }))).json()).setup).toMatchObject({ ready: false, recorded: true });
    expect(await (await setupPost(request("/api/studio/setup", { method: "POST", body: {}, cookie }))).json()).toMatchObject({ applied: true, setup: { ready: true } });
    expect(await sql()`SELECT name FROM schema_migrations WHERE name = ${STUDIO_MIGRATION}`).toHaveLength(1);
  });
});
