"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Drip, Melt } from "@/components/acid/Text";
import { stack } from "@/content/profile";
import { layerBlurbs, toolLogos, usedIn } from "@/content/services";

const layers = Object.entries(stack) as [string, readonly string[]][];
const total = layers.reduce((n, [, items]) => n + items.length, 0);
type Vars = CSSProperties & Record<`--${string}`, string>;
/** Each layer wears one of the four inks, in turn; the variables follow the palette when the portrait is tapped. */
const ink = (i: number): Vars => ({ "--lc": `var(--c${(i % 4) + 1})` });
const unitNo = (i: number) => String(i + 1).padStart(2, "0");
type Smooth = { scrollTo: (to: number, o: { immediate: boolean; force: boolean }) => void };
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
 * A tab pulls one unit out of the rack; a keycap fills in the tag: hung beside the rack on wide screens,
 * opened inside the picked tool's own unit on narrow ones, so the answer shows up where the finger is.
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
    const lenis = (window as unknown as { __lenis?: Smooth }).__lenis;
    if (lenis) lenis.scrollTo(window.scrollY + delta, { immediate: true, force: true });
    else window.scrollBy({ top: delta, behavior: "instant" });
  }, [tool]);

  return (
    <div className="stk">
      <div role="group" aria-label="Filter by layer" className="stk-tabs">
        {["All", ...layers.map(([name]) => name)].map((l, i) => (
          <button type="button" key={l} className="stk-tab" style={i ? ink(i - 1) : undefined} aria-pressed={l === layer} onClick={() => setLayer(l)}>
            <span className="stk-dot" aria-hidden="true" />
            {l}
          </button>
        ))}
      </div>

      <div className="rack">
        {layers.map(([name, items], i) => (
          <div key={name} style={ink(i)} className={layer === "All" ? "unit" : layer === name ? "unit lit" : "unit dim"}>
            <span className="ear" aria-hidden="true"><b>{unitNo(i)}</b></span>
            <div className="unit-body">
              <div className="unit-h">
                <Drip as="h3" className="disp unit-t" text={name} />
                <span className="dymo mono">{items.length} TOOLS</span>
              </div>
              <Melt className="unit-b" text={layerBlurbs[name] ?? ""} />
              <div className="keys">
                {items.map((n) => (
                  <button
                    type="button"
                    key={n}
                    className="key"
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
