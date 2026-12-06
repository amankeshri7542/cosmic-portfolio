"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Drip, Melt } from "@/components/acid/Text";
import { stack } from "@/content/profile";
import { layerBlurbs, toolLogos, usedIn } from "@/content/services";

const layers = Object.entries(stack) as [string, readonly string[]][];
const total = layers.reduce((n, [, items]) => n + items.length, 0);
type Vars = CSSProperties & Record<`--${string}`, string>;
/** Each layer wears one of the four inks, in turn; the variables follow the palette when the portrait is tapped. */
const ink = (i: number): Vars => ({ "--lc": `var(--c${(i % 4) + 1})` });
const unitNo = (i: number) => String(i + 1).padStart(2, "0");
type Smooth = { scrollTo: (to: number, o: { immediate?: boolean; force?: boolean; duration?: number; easing?: (t: number) => number; onComplete?: () => void }) => void };
const smooth = () => (window as unknown as { __lenis?: Smooth }).__lenis;
const subscribeNever = () => () => {};
/** Motion is off: the visitor asked the system for less of it, or pressed Pause motion in the footer. */
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
/** The fixed site header's height, from the stylesheet. */
const headerHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 72;
/**
 * Where the row of tabs pins itself: this far under the header (the same number as in stack.css). With the row's
 * own 8px of padding the tabs then sit exactly at the page's scroll padding, so focusing one never nudges the page.
 */
const PIN_GAP = 8;
/**
 * Where a key sits on screen by layout alone: offsets up to the rack, plus the rack's position. This ignores the picked
 * key's own tilt and the units' scroll-in slide, which are transforms, not jumps.
 */
const layoutTop = (el: HTMLElement) => {
  let top = 0;
  let e: HTMLElement | null = el;
  while (e && !e.classList.contains("rack")) {
    top += e.offsetTop;
    e = e.offsetParent as HTMLElement | null;
  }
  return top + (e?.getBoundingClientRect().top ?? 0);
};

/**
 * The tag: where I used the picked tool. Rendered twice and CSS shows one: beside the rack when wide,
 * inside the picked tool's unit when narrow. A display:none copy is out of the accessibility tree, so only the shown one speaks.
 */
function ToolTag({ tool, index, live }: { tool: string; index: number; live?: boolean }) {
  return (
    <div className="tagcard" style={ink(index)} aria-live={live ? "polite" : undefined}>
      <div className="tag-top mono">
        <span>WHERE I USED IT</span>
        <span className="tag-u">U{unitNo(index)} · {layers[index][0].toUpperCase()}</span>
      </div>
      <div className="tag-name">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG logos */}
        {toolLogos[tool] && <img src={toolLogos[tool]} alt="" width={34} height={34} decoding="async" />}
        <Drip key={tool} className="disp tag-t" text={tool} />
      </div>
      <ul className="tag-list" role="list">
        {(usedIn[tool] ?? []).map((u) => <li key={u}>{u}</li>)}
      </ul>
      <div className="tag-foot mono">{total} TOOLS IN {layers.length} LAYERS</div>
    </div>
  );
}

/**
 * The stack as a rack: six units bolted in, top to bottom, each with its tools on black keycaps.
 * A tab pulls one unit out of the rack and brings it to eye level; the tabs stay pinned under the header, so the
 * next one is always in reach. A keycap fills in the tag: hung beside the rack on wide screens, opened inside the
 * picked tool's own unit on narrow ones, so the answer shows up where the finger is.
 */
export function StackExplorer() {
  const [layer, setLayer] = useState("All");
  const [tool, setTool] = useState("PostgreSQL");
  const toolIndex = Math.max(0, layers.findIndex(([, items]) => items.includes(tool)));
  // When the open inline tag moves to another unit, everything below it shifts; keep the tapped key where it was.
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const delta = layoutTop(a.el) - a.top;
    if (Math.abs(delta) <= 1) return;
    const lenis = smooth();
    if (lenis) lenis.scrollTo(window.scrollY + delta, { immediate: true, force: true });
    else window.scrollBy({ top: delta, behavior: "instant" });
  }, [tool]);

  // The tabs pin themselves under the header once the page has woken up (they do nothing without JavaScript,
  // so they should not follow anyone down the page without it).
  const awake = useSyncExternalStore(subscribeNever, () => true, () => false);
  const tabs = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const rack = useRef<HTMLDivElement>(null);
  const heading = useRef<{ name: string; timer: number }>({ name: "", timer: 0 });

  // While pinned, the row wears a dark tray so the units passing under it do not show through.
  useEffect(() => {
    const el = tabs.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const line = headerHeight() + PIN_GAP;
    const io = new IntersectionObserver(
      ([e]) => el.toggleAttribute("data-stuck", e.intersectionRatio < 1 && e.boundingClientRect.top <= line + 1),
      { threshold: [1], rootMargin: `-${line + 1}px 0px 0px 0px` },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // On a narrow screen the row scrolls sideways: keep the pressed tab in sight.
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !on || el.scrollWidth <= el.clientWidth + 1) return;
    el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: still() ? "instant" : "smooth" });
  }, [layer]);

  useEffect(() => {
    const h = heading.current;
    return () => clearTimeout(h.timer);
  }, []);

  /**
   * A tab lights one unit, and that unit may be a screen away. Bring it to eye level: three tenths of the way
   * down the space left under the header and the pinned tabs, which puts its middle just above the screen's. When it lands it answers (a ring round the
   * unit, a ripple through its keys; see stack.css). With motion off the page simply goes there.
   */
  const bring = useCallback((name: string) => {
    const unit = rack.current?.querySelector<HTMLElement>(`.unit[data-layer="${name}"]`);
    if (!unit) return;
    const h = heading.current;
    clearTimeout(h.timer);
    h.name = name;
    const land = () => {
      if (h.name !== name) return; // another tab was pressed on the way
      h.name = "";
      clearTimeout(h.timer);
      unit.removeAttribute("data-arrive");
      void unit.offsetWidth; // so pressing the same tab twice plays it twice
      unit.setAttribute("data-arrive", "");
      h.timer = window.setTimeout(() => unit.removeAttribute("data-arrive"), 1300);
    };
    const head = headerHeight() + PIN_GAP + (tabs.current?.offsetHeight ?? 0) + 12;
    const room = window.innerHeight - head;
    const want = head + Math.max(12, (room - unit.offsetHeight) * 0.3);
    const delta = layoutTop(unit) - want;
    if (Math.abs(delta) < 40) return land(); // already there
    const to = Math.max(0, window.scrollY + delta);
    const lenis = smooth();
    if (still()) {
      h.name = "";
      if (lenis) lenis.scrollTo(to, { immediate: true, force: true });
      else window.scrollTo({ top: to, behavior: "instant" });
      return;
    }
    if (lenis) {
      lenis.scrollTo(to, { duration: 0.95, easing: (t) => 1 - Math.pow(1 - t, 4), onComplete: land });
      h.timer = window.setTimeout(land, 1500); // in case the glide is interrupted and never reports
    } else {
      window.scrollTo({ top: to, behavior: "smooth" });
      if ("onscrollend" in window) window.addEventListener("scrollend", land, { once: true });
      h.timer = window.setTimeout(land, 1100);
    }
  }, []);

  return (
    <div className="stk" data-live={awake || undefined}>
      <div className="stk-tabs" ref={tabs}>
        <div role="group" aria-label="Filter by layer" className="stk-row" ref={row}>
          {["All", ...layers.map(([name]) => name)].map((l, i) => (
            <button
              type="button"
              key={l}
              className="stk-tab"
              style={i ? ink(i - 1) : undefined}
              aria-pressed={l === layer}
              onClick={() => {
                setLayer(l);
                if (l !== "All") bring(l);
              }}
            >
              <span className="stk-dot" aria-hidden="true" />
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="rack" ref={rack}>
        {layers.map(([name, items], i) => (
          <div key={name} style={ink(i)} data-layer={name} className={layer === "All" ? "unit" : layer === name ? "unit lit" : "unit dim"}>
            <span className="ear" aria-hidden="true"><b>{unitNo(i)}</b></span>
            <div className="unit-body">
              <div className="unit-h">
                <Drip as="h3" className="disp unit-t" text={name} />
                <span className="dymo mono">{items.length} TOOLS</span>
              </div>
              <Melt className="unit-b" text={layerBlurbs[name] ?? ""} />
              <div className="keys">
                {items.map((n, k) => (
                  <button
                    type="button"
                    key={n}
                    className="key"
                    style={{ "--i": String(k) } as Vars}
                    // With one layer lit, Tab goes from the tabs straight to that layer's keys instead of walking
                    // through every dark unit above it (which would also scroll the lit one away). The dark keys
                    // can still be clicked, and "All" puts every key back in the Tab order.
                    tabIndex={layer === "All" || layer === name ? undefined : -1}
                    aria-pressed={n === tool}
                    onClick={(e) => {
                      if (n === tool) return;
                      anchor.current = { el: e.currentTarget, top: layoutTop(e.currentTarget) };
                      setTool(n);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG logos */}
                    {toolLogos[n] && <img src={toolLogos[n]} alt="" width={20} height={20} loading="lazy" decoding="async" />}
                    {n}
                  </button>
                ))}
              </div>
              {/* every unit keeps its live slot, so a tag arriving in a new unit is announced, not just inserted */}
              <div className="tag-slot" aria-live="polite">
                {i === toolIndex && <ToolTag tool={tool} index={toolIndex} />}
              </div>
            </div>
            <span className="ear r" aria-hidden="true" />
          </div>
        ))}
      </div>

      <div className="hang">
        <ToolTag tool={tool} index={toolIndex} live />
      </div>
    </div>
  );
}
