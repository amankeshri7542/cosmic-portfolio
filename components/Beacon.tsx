"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Counts page views on this site's own database. No cookies, no storage, no identifiers in the browser:
// the server derives a daily key it cannot link across days. See lib/studio/hits.ts.

type Nav = Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };

function optedOut() {
  const nav = navigator as Nav;
  const win = window as Window & { doNotTrack?: string };
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1" || nav.doNotTrack === "yes" || nav.msDoNotTrack === "1" || win.doNotTrack === "1";
}

function send(body: { p: string; r?: string; e?: string }) {
  try {
    if (optedOut()) return;
    const data = JSON.stringify(body);
    // A plain-text beacon is fire-and-forget and survives the page closing; fetch(keepalive) is the fallback.
    if (navigator.sendBeacon?.("/api/hit", data)) return;
    void fetch("/api/hit", { method: "POST", body: data, keepalive: true, credentials: "same-origin", headers: { "Content-Type": "text/plain" } }).catch(() => {});
  } catch {
    // Counting must never affect the page.
  }
}

let last = { path: "", at: 0 };
let first = true;

/** Record a named event, e.g. track("kite_open"). Lowercase letters, digits and underscores, up to 32. */
export function track(name: string) {
  if (typeof window === "undefined" || !/^[a-z][a-z0-9_]{0,31}$/.test(name)) return;
  send({ p: location.pathname, e: name });
}

/** Reports a page view on load and after each client-side navigation. Renders nothing. */
export function Beacon() {
  const pathname = usePathname();
  useEffect(() => {
    const path = location.pathname;
    const now = Date.now();
    if (path === last.path && now - last.at < 1500) return; // React may run effects twice in development
    last = { path, at: now };
    // The referrer only means something on the first page; later ones are internal navigations.
    const referrer = first ? document.referrer : "";
    first = false;
    const report = () => send(referrer ? { p: path, r: referrer } : { p: path });
    // A prerendered page that has not been shown yet is not a view: wait until it is.
    const doc = document as Document & { prerendering?: boolean };
    if (doc.prerendering) document.addEventListener("prerenderingchange", report, { once: true });
    else report();
  }, [pathname]);
  return null;
}
