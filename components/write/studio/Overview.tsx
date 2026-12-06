"use client";

import { useEffect, useState } from "react";
import type { View } from "../Studio";
import { ApiError, studio, type OverviewData, type Ranked, type Setup } from "./api";
import { DailyChart } from "./Chart";
import { ago, countryName, deviceName, longDay, num } from "./format";
import s from "./studio.module.css";

const RANGES = [7, 30, 90] as const;

type Props = {
  onUnread: (n: number) => void;
  onExpired: () => void;
  openMessage: (id: number) => void;
  goTo: (view: View) => void;
};

export function Overview({ onUnread, onExpired, openMessage, goTo }: Props) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [state, setState] = useState<{ setup: Setup; data: OverviewData | null } | null>(null);
  const [loaded, setLoaded] = useState<string>("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const key = `${range}:${attempt}`;
  const loading = loaded !== key;
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let live = true;
    studio.overview(range)
      .then((next) => {
        if (!live) return;
        setState(next);
        setError("");
        if (next.data) onUnread(next.data.messages.unread);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) return onExpired();
        setError(e instanceof Error ? e.message : "Couldn’t load the overview.");
      })
      .finally(() => { if (live) setLoaded(`${range}:${attempt}`); });
    return () => { live = false; };
  }, [range, attempt, onUnread, onExpired]);

  if (!state) {
    return (
      <div className={s.page}>
        <h1 className={s.title}>Overview</h1>
        {error ? <ErrorNote message={error} retry={retry} /> : <p className={s.muted} aria-busy="true">Counting…</p>}
      </div>
    );
  }

  if (!state.setup.ready) return <SetupPanel setup={state.setup} onDone={retry} onExpired={onExpired} />;
  const d = state.data!;
  const quiet = d.totals.month.views === 0;

  return (
    <div className={s.page} data-loading={loading || undefined}>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>{longDay(d.today)} · India time</p>
          <h1 className={s.title}>Overview</h1>
        </div>
      </header>

      <section aria-label="Headline numbers" className={s.stats}>
        <Stat label="Today" visitors={d.totals.today.visitors} views={d.totals.today.views} />
        <Stat label="Last 7 days" visitors={d.totals.week.visitors} views={d.totals.week.views} />
        <Stat label="Last 30 days" visitors={d.totals.month.visitors} views={d.totals.month.views} />
        <a className={`${s.stat} ${s.statInbox}`} href="/write?view=messages" onClick={(e) => { e.preventDefault(); goTo("messages"); }}>
          <span className={s.statLabel}>Inbox</span>
          <span className={s.statN}>{num(d.messages.unread)}</span>
          <span className={s.statSub}>{d.messages.unread === 1 ? "unread message" : "unread messages"}</span>
          <span className={s.statSub}>{num(d.messages.total)} in all</span>
        </a>
      </section>

      {error && <ErrorNote message={error} retry={retry} />}

      {quiet && (
        <section className={s.welcome} aria-labelledby="welcome-h">
          <h2 id="welcome-h">No visits counted yet.</h2>
          <p>
            Counting starts with the next visitor. Each person is counted once a day, without cookies or anything stored on
            their device, and nobody is followed from one day to the next. Bots, link previews, people who ask not to be tracked,
            and you (while signed in here) are left out.
          </p>
        </section>
      )}

      <section className={s.card} aria-labelledby="daily-h">
        <div className={s.cardHead}>
          <h2 id="daily-h" className={s.cardTitle}><span className={s.key} data-ink="visitors" aria-hidden="true" />Visitors per day</h2>
          <div className={s.range} role="group" aria-label="Period for the chart and lists">
            {RANGES.map((r) => (
              <button key={r} type="button" className={s.rangeBtn} aria-pressed={range === r} onClick={() => setRange(r)}>{r} days</button>
            ))}
          </div>
        </div>
        <DailyChart points={d.daily} range={d.range} />
      </section>

      <div className={s.grid}>
        <RankedCard title="Top pages" column="Page" ink="views" metric="views" rows={d.pages} name={(k) => k} empty="Pages people read will be listed here." mono />
        <RankedCard title="Where visitors came from" column="Site" ink="visitors" metric="visitors" rows={d.referrers} name={(k) => k} empty="No visits from other sites yet. Search engines, social posts and links elsewhere will show up here." />
        <RankedCard title="Countries" column="Country" ink="visitors" metric="visitors" rows={d.countries} name={countryName} empty="Countries appear once visits come in (only on the live site)." />
        <RankedCard title="Devices" column="Device" ink="visitors" metric="visitors" rows={d.devices} name={deviceName} empty="Phones, tablets and computers will be split out here." share />
      </div>

      <div className={s.grid}>
        <section className={s.card} aria-labelledby="inbox-h">
          <div className={s.cardHead}>
            <h2 id="inbox-h" className={s.cardTitle}><span className={s.key} data-ink="messages" aria-hidden="true" />New messages</h2>
            <a className={s.textButton} href="/write?view=messages" onClick={(e) => { e.preventDefault(); goTo("messages"); }}>Open the inbox</a>
          </div>
          {d.messages.latest.length === 0 ? (
            <p className={s.muted}>{d.messages.total ? "You’ve read everything." : "No messages yet. When someone writes through the contact form, it lands here."}</p>
          ) : (
            <ul role="list" className={s.latest}>
              {d.messages.latest.map((m) => (
                <li key={m.id}>
                  <a href={`/write?view=messages&id=${m.id}`} onClick={(e) => { e.preventDefault(); openMessage(m.id); }}>
                    <span className={s.latestTop}><b>{m.name || "No name"}</b><span className={s.muted}>{ago(m.createdAt)}</span></span>
                    <span className={s.latestText}>{m.preview}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={s.card} aria-labelledby="site-h">
          <div className={s.cardHead}>
            <h2 id="site-h" className={s.cardTitle}><span className={s.key} data-ink="writing" aria-hidden="true" />Writing and the site</h2>
          </div>
          <dl className={s.facts}>
            <div><dt>Published articles</dt><dd>{num(d.posts.published)}</dd></div>
            <div><dt>Drafts</dt><dd>{num(d.posts.drafts)}</dd></div>
            <div><dt>Kite rides started</dt><dd>{num(d.kiteRides)}<span className={s.muted}> · {d.range} days</span></dd></div>
          </dl>
          <p className={s.row}>
            <a className="button button--solid" href="/write?view=writing" onClick={(e) => { e.preventDefault(); goTo("writing"); }}>Write</a>
            <a className="button" href="/write?view=site" onClick={(e) => { e.preventDefault(); goTo("site"); }}>Availability and résumé</a>
          </p>
        </section>
      </div>

      <p className={s.footnote}>
        A visitor is one person on one day (India time, IST), so someone who comes back on two days counts twice. Page views count every page they open.
      </p>
    </div>
  );
}

function Stat({ label, visitors, views }: { label: string; visitors: number; views: number }) {
  return (
    <div className={s.stat}>
      <span className={s.statLabel}>{label}</span>
      <span className={s.statN} data-ink="visitors">{num(visitors)}</span>
      <span className={s.statSub}>{visitors === 1 ? "visitor" : "visitors"}</span>
      <span className={s.statSub}><b data-ink="views">{num(views)}</b> {views === 1 ? "page view" : "page views"}</span>
    </div>
  );
}

function RankedCard({ title, column, rows, name, ink, metric, empty, mono, share }: {
  title: string;
  column: string;
  rows: Ranked[];
  name: (key: string) => string;
  ink: "visitors" | "views";
  metric: "visitors" | "views";
  empty: string;
  mono?: boolean;
  share?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  const total = rows.reduce((t, r) => t + r[metric], 0) || 1;
  const id = `rank-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section className={s.card} aria-labelledby={id}>
      <div className={s.cardHead}>
        <h2 id={id} className={s.cardTitle}><span className={s.key} data-ink={ink} aria-hidden="true" />{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className={s.muted}>{empty}</p>
      ) : (
        <table className={s.rank}>
          <thead>
            <tr><th scope="col">{column}</th><th scope="col" className={s.numCol}>{metric === "views" ? "Views" : "Visitors"}</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className={mono ? s.mono : undefined}>
                  <span className={s.rankName}>{name(r.key)}</span>
                  <span className={s.rankBar} data-ink={ink} style={{ width: `${(r[metric] / max) * 100}%` }} aria-hidden="true" />
                </th>
                <td className={s.numCol}>{num(r[metric])}{share && <span className={s.muted}> · {Math.round((r[metric] / total) * 100)}%</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ErrorNote({ message, retry }: { message: string; retry: () => void }) {
  return (
    <p className={s.error} role="alert">
      {message} <button type="button" className={s.textButton} onClick={retry}>Try again</button>
    </p>
  );
}

function SetupPanel({ setup, onDone, onExpired }: { setup: Setup; onDone: () => void; onExpired: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      await studio.finishSetup();
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onExpired();
      setError(e instanceof Error ? e.message : "Setup didn’t finish.");
      setBusy(false);
    }
  }
  return (
    <div className={s.page}>
      <h1 className={s.title}>Overview</h1>
      <section className={s.setup} aria-labelledby="setup-h">
        <p className={s.eyebrow}>One step left</p>
        <h2 id="setup-h">Finish setup</h2>
        {setup.database ? (
          <>
            <p>
              The studio needs a few additions to the database: a table for visit counts, one for site settings, and a
              “read” mark on messages. Nothing that exists now is changed or removed. Until this is done, visits aren’t
              counted and the site keeps its current wording.
            </p>
            <p className={s.row}>
              <button type="button" className="button button--solid" onClick={run} disabled={busy}>{busy ? "Setting up…" : "Finish setup"}</button>
              <span className={s.muted}>Applies {setup.migration}</span>
            </p>
            {error && <p className={s.error} role="alert">{error}</p>}
          </>
        ) : (
          <p>No database is connected to this server, so there is nothing to set up here.</p>
        )}
      </section>
    </div>
  );
}
