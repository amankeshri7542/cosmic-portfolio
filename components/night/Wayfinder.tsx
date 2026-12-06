"use client";

import { useEffect, useRef, useState } from "react";

// A small pill in the right margin of the long home page: the next section and how far down it is. Press it to go
// there. It borrows the ride's heads-up display on purpose: the page is flown through too.
// Shown only on screens wide enough to have a margin beside the column (it must never sit on the content), after
// the first screen, while the page is moving and for a moment after. Never while the kite ride has the screen.

const STOPS: [sec: string, label: string][] = [
  ["about", "About"],
  ["experience", "Experience"],
  ["services", "Services"],
  ["night", "Step outside"],
  ["stack", "Tech stack"],
  ["work", "Case studies"],
  ["fresh", "Fresh builds"],
  ["more", "Shipped and live"],
  ["brief", "Start a project"],
  ["proc", "How it goes"],
  ["faq", "Questions"],
  ["writing", "Writing"],
  ["contact", "Contact"],
];
const PX_PER_METRE = 10;

export function Wayfinder() {
  const metres = useRef<HTMLSpanElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const wide = matchMedia("(min-width: 1860px)"); // the same line as in night.css: only where the page has a margin
    const els = STOPS.map(([sec, label]) => ({ el: document.querySelector<HTMLElement>(`main [data-sec="${sec}"]`), label })).filter((s): s is { el: HTMLElement; label: string } => !!s.el);
    let raf = 0, shown: string | null = null;
    const read = () => {
      raf = 0;
      let found: { el: HTMLElement; label: string } | null = null, dist = 0;
      if (wide.matches && window.scrollY > window.innerHeight * 0.6) {
        for (const s of els) {
          const top = s.el.getBoundingClientRect().top;
          if (top > window.innerHeight * 0.55) {
            found = s;
            dist = top - 72;
            break;
          }
        }
      }
      target.current = found?.el ?? null;
      if ((found?.label ?? null) !== shown) {
        shown = found?.label ?? null;
        setNext(shown);
      }
      if (found && metres.current) metres.current.textContent = `${Math.max(1, Math.round(dist / PX_PER_METRE))} m`;
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    let rest = 0;
    const onScroll = () => {
      ask();
      setMoving(true);
      clearTimeout(rest);
      rest = window.setTimeout(() => setMoving(false), 1800);
    };
    ask();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(rest);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", ask);
    };
  }, []);

  function go() {
    const el = target.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <button type="button" className={`wayf${next ? " on" : ""}${moving ? "" : " rest"}`} onClick={go} tabIndex={next ? 0 : -1} aria-hidden={next ? undefined : true}>
      <i aria-hidden="true">↓</i>
      <span className="sr">Next section: </span>
      <span>{next ?? "Next"}</span>
      <span className="wayf-m" ref={metres} />
    </button>
  );
}
