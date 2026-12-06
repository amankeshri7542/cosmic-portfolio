"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Desk } from "./Desk";
import { Login } from "./Login";
import { Messages } from "./studio/Messages";
import { Overview } from "./studio/Overview";
import { Site } from "./studio/Site";
import { studio } from "./studio/api";
import s from "./studio/studio.module.css";
import w from "./write.module.css";

export type View = "overview" | "writing" | "messages" | "site";
const VIEWS: { id: View; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "writing", label: "Writing" },
  { id: "messages", label: "Messages" },
  { id: "site", label: "Site" },
];

type Place = { view: View; message: number | null };

function readPlace(): Place {
  const q = new URLSearchParams(location.search);
  const v = q.get("view");
  const view = VIEWS.some((x) => x.id === v) ? (v as View) : "overview";
  const id = Number(q.get("id"));
  return { view, message: view === "messages" && Number.isSafeInteger(id) && id > 0 ? id : null };
}

function urlFor(p: Place) {
  const q = new URLSearchParams();
  if (p.view !== "overview") q.set("view", p.view);
  if (p.message) q.set("id", String(p.message));
  const qs = q.toString();
  return qs ? `/write?${qs}` : "/write";
}

/**
 * The private studio at /write: one sign-in, then Overview, Writing (the publishing desk, unchanged),
 * Messages and Site. The current view lives in the address (?view=…), so a reload or a bookmark returns to it.
 */
export function Studio() {
  const [auth, setAuth] = useState<"checking" | "in" | "out">("checking");
  const [reason, setReason] = useState<string>();
  // Only the loading screen renders before the session check, so reading the address here cannot cause a hydration mismatch.
  const [place, setPlace] = useState<Place>(() => (typeof window === "undefined" ? { view: "overview", message: null } : readPlace()));
  const [deskOpened, setDeskOpened] = useState(() => place.view === "writing");
  const [unread, setUnread] = useState<number | null>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const onPop = () => {
      const next = readPlace();
      setPlace(next);
      if (next.view === "writing") setDeskOpened(true);
    };
    window.addEventListener("popstate", onPop);
    api.session()
      .then((r) => {
        if (r.configured === false) setReason("The studio isn’t configured here yet: the server needs a database and an editor password hash.");
        setAuth(r.authenticated ? "in" : "out");
      })
      .catch(() => setAuth("out"));
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((next: Place, replace = false) => {
    setPlace(next);
    if (next.view === "writing") setDeskOpened(true);
    const url = urlFor(next);
    if (url !== location.pathname + location.search) history[replace ? "replaceState" : "pushState"](null, "", url);
  }, []);

  const navigate = (view: View) => {
    go({ view, message: null });
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  };

  // The desk stays mounted (and keeps its open article) while another view is showing. Its keyboard
  // shortcuts must not fire from there, or a publish dialog could open out of sight.
  useEffect(() => {
    if (place.view === "writing") return;
    const block = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "s" || e.key.toLowerCase() === "p")) e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [place.view]);

  // The unread count on the Messages tab, when neither the Overview nor the inbox has reported it yet.
  useEffect(() => {
    if (auth !== "in" || unread !== null || place.view === "overview" || place.view === "messages") return;
    studio.messages().then((r) => setUnread(r.counts.unread)).catch(() => {});
  }, [auth, unread, place.view]);

  const signedOut = useCallback((why?: string) => {
    setReason(why);
    setDeskOpened(false);
    setUnread(null);
    setAuth("out");
  }, []);

  async function signOut() {
    await api.logout().catch(() => {});
    signedOut();
  }

  if (auth === "checking") return <main className={w.loading} aria-busy="true">Opening the studio…</main>;
  if (auth === "out") {
    return <Login eyebrow="Studio · private" heading="Sign in to the studio." reason={reason} onDone={() => { setReason(undefined); setAuth("in"); }} />;
  }

  const onExpired = () => signedOut("Your session ended. Sign in again.");
  const view = place.view;

  return (
    <div className={s.shell} data-view={view}>
      <header className={s.nav}>
        <p className={s.brand}>Studio</p>
        <nav aria-label="Studio" className={s.tabs}>
          {VIEWS.map((v) => (
            <a
              key={v.id}
              href={urlFor({ view: v.id, message: null })}
              className={s.tab}
              aria-current={view === v.id ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                navigate(v.id);
              }}
            >
              {v.label}
              {v.id === "messages" && unread ? <span className={s.count}><span className="visually-hidden">, </span>{unread}<span className="visually-hidden"> unread</span></span> : null}
            </a>
          ))}
        </nav>
        <div className={s.navEnd}>
          <a className={s.navLink} href="/" target="_blank" rel="noopener">View site <span aria-hidden="true">↗</span></a>
          {/* In Writing, the desk's own "Sign out" saves the open article first. */}
          {view !== "writing" && <button type="button" className={s.navLink} onClick={signOut}>Sign out</button>}
        </div>
      </header>

      {/* The desk is the page's main landmark while it shows. Hidden, it is not one, so there is only ever one. */}
      {deskOpened && (
        <main className={s.deskFrame} hidden={view !== "writing"} inert={view !== "writing" || undefined}>
          <Desk onSignOut={() => signedOut()} />
        </main>
      )}

      {view !== "writing" && (
        <main ref={main} tabIndex={-1} className={s.main}>
          {view === "overview" && <Overview onUnread={setUnread} onExpired={onExpired} openMessage={(id) => go({ view: "messages", message: id })} goTo={navigate} />}
          {view === "messages" && <Messages selected={place.message} onSelect={(id) => go({ view: "messages", message: id }, place.message !== null && id !== null)} onUnread={setUnread} onExpired={onExpired} />}
          {view === "site" && <Site onExpired={onExpired} />}
        </main>
      )}
    </div>
  );
}
