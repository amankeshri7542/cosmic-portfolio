"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { DayPoint } from "./api";
import { longDay, num, shortDay, ticks } from "./format";
import s from "./studio.module.css";

const H = 220;
const PAD = { top: 14, right: 8, bottom: 28, left: 40 };
const R = 4;

/** A column with a 4px rounded data end and a square foot on the baseline. */
function column(x: number, y: number, w: number, h: number) {
  const r = Math.min(R, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Visitors per day as columns in the visitors ink. Pointer or arrow keys read any day (visitors and page views);
 * the same numbers are in a real table below, which screen readers get without asking.
 */
export function DailyChart({ points, range }: { points: DayPoint[]; range: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const max = Math.max(0, ...points.map((p) => p.visitors));
  const axis = ticks(max);
  const top = axis[axis.length - 1];
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, n);
  const barW = Math.max(1, Math.min(24, band - 2));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const total = points.reduce((t, p) => t + p.visitors, 0);
  const peak = points.reduce((best, p) => (p.visitors > best.visitors ? p : best), points[0] ?? { day: "", visitors: 0, views: 0 });
  const labelIdx = n > 1 ? [0, Math.floor((n - 1) / 2), n - 1] : [0];
  const a = active !== null ? points[active] : null;
  const tipLeft = active !== null ? Math.min(Math.max(PAD.left + active * band + band / 2, 70), width - 70) : 0;

  function onKey(e: React.KeyboardEvent) {
    const last = n - 1;
    const cur = active ?? last;
    const next = e.key === "ArrowLeft" ? Math.max(0, cur - 1) : e.key === "ArrowRight" ? Math.min(last, cur + 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  }

  const summary = max === 0
    ? `No visitors counted in the last ${range} days yet.`
    : `${num(total)} visitors in the last ${range} days. Busiest day ${longDay(peak.day)} with ${num(peak.visitors)}.`;

  return (
    <figure className={s.chart}>
      <div
        ref={box}
        className={s.plot}
        tabIndex={0}
        role="group"
        aria-roledescription="chart"
        aria-label={`Visitors per day. ${summary} Use the left and right arrow keys to read each day.`}
        onKeyDown={onKey}
        onFocus={() => setActive((v) => v ?? n - 1)}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden="true">
          {axis.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? s.baseline : s.gridline} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className={s.tick}>{num(t)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = PAD.left + i * band + (band - barW) / 2;
            const h = (p.visitors / top) * plotH;
            return (
              <g key={p.day}>
                {h > 0 && <path d={column(x, PAD.top + plotH - h, barW, h)} className={s.bar} data-active={active === i || undefined} />}
                <rect x={PAD.left + i * band} y={PAD.top} width={band} height={plotH + PAD.bottom} fill="transparent" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
              </g>
            );
          })}
          {active !== null && <line x1={PAD.left + active * band + band / 2} x2={PAD.left + active * band + band / 2} y1={PAD.top} y2={PAD.top + plotH} className={s.cross} />}
          {labelIdx.map((i, k) => (
            <text key={i} x={PAD.left + i * band + band / 2} y={H - 8} textAnchor={k === 0 ? "start" : k === labelIdx.length - 1 ? "end" : "middle"} className={s.tick}>
              {points[i] ? shortDay(points[i].day) : ""}
            </text>
          ))}
        </svg>
        {a && (
          <div className={s.tip} style={{ left: tipLeft }} aria-hidden="true">
            <b>{num(a.visitors)}</b> <span>visitors</span>
            <br />
            <b>{num(a.views)}</b> <span>page views</span>
            <br />
            <span className={s.tipDay}>{longDay(a.day)}</span>
          </div>
        )}
        <p className="visually-hidden" aria-live="polite">{a ? `${longDay(a.day)}: ${a.visitors} visitors, ${a.views} page views.` : ""}</p>
      </div>
      <figcaption className={s.chartFoot}>
        <span>{summary}</span>
        <button type="button" className={s.textButton} aria-expanded={showTable} aria-controls={tableId} onClick={() => setShowTable((v) => !v)}>
          {showTable ? "Hide the numbers" : "Show the numbers"}
        </button>
      </figcaption>
      <div id={tableId} className={showTable ? s.tableWrap : "visually-hidden"}>
        <table className={s.table}>
          <caption className="visually-hidden">Visitors and page views per day, last {range} days (India time)</caption>
          <thead>
            <tr><th scope="col">Day</th><th scope="col" className={s.numCol}>Visitors</th><th scope="col" className={s.numCol}>Page views</th></tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.day}><th scope="row">{longDay(p.day)}</th><td className={s.numCol}>{num(p.visitors)}</td><td className={s.numCol}>{num(p.views)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
