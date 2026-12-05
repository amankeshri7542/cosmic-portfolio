import type { CSSProperties } from "react";
import { icons, type IconName } from "./icons";

// The desi frame: a mandala that carries the stack, a truck-art band and a dripping checkerboard.
// All three are plain SVG drawn on the server in the palette's inks (classes f1–f5 / s1–s5 in styles/acid.css),
// so tapping the portrait recolours them with everything else. They are decoration: aria-hidden, no text to read
// except the band's four words, which the band's label repeats.

type Vars = CSSProperties & Record<`--${string}`, string>;

const turn = (n: number, step: number, offset = 0) => Array.from({ length: n }, (_, i) => i * step + offset);

/** Stack medallions that ride the mandala's middle ring. A word stands in where there is no single mark. */
export const stackRing: { icon?: IconName; word?: string; label: string }[] = [
  { icon: "react", label: "React" },
  { icon: "nextdotjs", label: "Next.js" },
  { icon: "typescript", label: "TypeScript" },
  { icon: "nodedotjs", label: "Node.js" },
  { icon: "rust", label: "Rust" },
  { icon: "postgresql", label: "PostgreSQL" },
  { icon: "docker", label: "Docker" },
  { word: "AWS", label: "AWS" },
];

/**
 * The mandala behind the portrait, in three layers that turn against each other:
 * an outer wreath of 24 petals and diamonds, a middle ring of 8 petals whose gaps hold the stack medallions,
 * and a still inner ring of spokes and rangoli dots. Each layer is its own element so the browser can turn it
 * on the compositor; the medallions counter-turn and stay upright.
 */
export function Mandala() {
  return (
    <span className="mandala" aria-hidden="true">
      <svg className="mnd mnd-out" viewBox="0 0 600 600">
        <defs>
          <g id="mdl-pa">
            <path className="f2 ink" d="M300,10 C314,25 315,45 300,58 C285,45 286,25 300,10 Z" />
            <path className="f1 ink-t" d="M300,21 C307,31 307,42 300,50 C293,42 293,31 300,21 Z" />
            <circle className="fp" cx="300" cy="16" r="2.2" />
          </g>
          <g id="mdl-pb">
            <path className="f4 ink" d="M300,10 C314,25 315,45 300,58 C285,45 286,25 300,10 Z" />
            <path className="f1 ink-t" d="M300,21 C307,31 307,42 300,50 C293,42 293,31 300,21 Z" />
            <circle className="fp" cx="300" cy="16" r="2.2" />
          </g>
          <g id="mdl-d">
            <polygon className="f5 ink-t" points="300,30 306.5,42 300,54 293.5,42" />
            <circle className="fk" cx="300" cy="42" r="2" />
          </g>
        </defs>
        <circle className="s3 dash" cx="300" cy="300" r="296" />
        <circle className="s2" cx="300" cy="300" r="289" strokeWidth="2" fill="none" />
        {turn(24, 15).map((a, i) => <use key={a} href={i % 2 ? "#mdl-pb" : "#mdl-pa"} transform={`rotate(${a} 300 300)`} />)}
        {turn(24, 15, 7.5).map((a) => <use key={a} href="#mdl-d" transform={`rotate(${a} 300 300)`} />)}
      </svg>

      <svg className="mnd mnd-mid" viewBox="0 0 600 600">
        <defs>
          <g id="mdl-ma">
            <path className="f3 ink" d="M300,66 C313,79 314,97 300,110 C286,97 287,79 300,66 Z" />
            <path className="f2 ink-t" d="M300,76 C306,84 306,94 300,101 C294,94 294,84 300,76 Z" />
            <circle className="fp" cx="300" cy="88" r="2.6" />
          </g>
          <g id="mdl-mb">
            <path className="f1 ink" d="M300,66 C313,79 314,97 300,110 C286,97 287,79 300,66 Z" />
            <path className="f4 ink-t" d="M300,76 C306,84 306,94 300,101 C294,94 294,84 300,76 Z" />
            <circle className="fk" cx="300" cy="88" r="2.6" />
          </g>
        </defs>
        <circle className="disc s1" cx="300" cy="300" r="240" strokeWidth="3" />
        {turn(8, 45, 22.5).map((a, i) => <use key={a} href={i % 2 ? "#mdl-mb" : "#mdl-ma"} transform={`rotate(${a} 300 300)`} />)}
      </svg>

      <svg className="mnd mnd-in" viewBox="0 0 600 600">
        <defs>
          <g id="mdl-s">
            <line className="s5" x1="300" y1="118" x2="300" y2="134" strokeWidth="1.4" />
            <circle className="f1" cx="300" cy="126" r="2.4" />
          </g>
          <g id="mdl-t">
            <line className="s5" x1="300" y1="118" x2="300" y2="134" strokeWidth="1.4" />
            <circle className="fp" cx="300" cy="126" r="2.4" />
          </g>
        </defs>
        <circle className="s4" cx="300" cy="300" r="184" strokeWidth="2" fill="none" />
        {turn(32, 11.25).map((a, i) => <use key={a} href={i % 2 ? "#mdl-t" : "#mdl-s"} transform={`rotate(${a} 300 300)`} />)}
        <circle className="core s1 dash" cx="300" cy="300" r="160" />
      </svg>

      <span className="orbit">
        {stackRing.map((s, i) => (
          <i key={s.label} title={s.label} style={{ "--a": `${i * 45 - 90}deg`, "--oc": `var(--c${(i % 5) + 1})` } as Vars}>
            {s.icon ? (
              <svg viewBox="0 0 24 24" fill="currentColor"><path d={icons[s.icon]} /></svg>
            ) : (
              s.word
            )}
          </i>
        ))}
      </span>
    </span>
  );
}

const lotus = (
  <>
    <path className="f2 ink" d="M0,-30 C12,-18 14,6 0,20 C-14,6 -12,-18 0,-30 Z" />
    <path className="f4 ink" d="M0,-24 C22,-18 28,4 8,20 C4,4 6,-12 0,-24 Z" />
    <path className="f4 ink" d="M0,-24 C-22,-18 -28,4 -8,20 C-4,4 -6,-12 0,-24 Z" />
    <path className="f1 ink" d="M8,18 C28,16 38,2 34,-12 C22,-2 14,6 8,18 Z" />
    <path className="f1 ink" d="M-8,18 C-28,16 -38,2 -34,-12 C-22,-2 -14,6 -8,18 Z" />
    <ellipse className="f5 ink" cx="0" cy="22" rx="22" ry="6" />
    <circle className="fp" cx="0" cy="-4" r="4" />
  </>
);

const feather = (eye: number) => (
  <>
    <path className="f5 ink" d="M0,-32 C18,-22 22,12 0,32 C-22,12 -18,-22 0,-32 Z" />
    <path className="f1 ink-t" d="M0,-22 C12,-14 14,8 0,20 C-14,8 -12,-14 0,-22 Z" />
    <ellipse className="f3 ink-t" cx="0" cy="-2" rx="8" ry="11" />
    <ellipse className="fk" cx="0" cy="1" rx="4.5" ry="6" />
    <circle className="fp" cx={eye} cy="-1.5" r="1.6" />
  </>
);

/**
 * A painted lorry tailboard as the section divider: scalloped edges, diamond chevrons, lotus and peacock
 * feathers, and four words in the hand-painted accent face. The band crops at its sides on narrow screens,
 * so the words stay the same size relative to the band.
 */
export function TruckBand({ words = ["BUILD", "TEST", "SHIP", "REPEAT"] }: { words?: string[] }) {
  const text = words.join(" · ");
  return (
    <div className="truck sec" data-sec="truck" role="img" aria-label={`Painted truck-art band: ${words.join(", ")}`}>
      <svg viewBox="0 0 1440 164" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <pattern id="trk-chev" width="32" height="16" patternUnits="userSpaceOnUse">
            <rect className="fk" width="32" height="16" />
            <polygon className="f1" points="0,8 8,0 16,8 8,16" />
            <polygon className="f2" points="16,8 24,0 32,8 24,16" />
            <circle className="fk" cx="8" cy="8" r="2.2" />
            <circle className="fp" cx="24" cy="8" r="2.2" />
          </pattern>
          <pattern id="trk-top" width="36" height="14" patternUnits="userSpaceOnUse">
            <path className="f4 ink" d="M0,14 A18,14 0 0,1 36,14 Z" />
            <circle className="f1" cx="18" cy="10" r="3" />
          </pattern>
          <pattern id="trk-bot" width="36" height="14" patternUnits="userSpaceOnUse">
            <path className="f4 ink" d="M0,0 A18,14 0 0,0 36,0 Z" />
            <circle className="f1" cx="18" cy="4" r="3" />
          </pattern>
        </defs>
        <rect className="trk-ground" width="1440" height="164" />
        <rect width="1440" height="14" fill="url(#trk-top)" />
        <rect y="14" width="1440" height="16" fill="url(#trk-chev)" />
        <rect className="f2" y="30" width="1440" height="104" />
        <rect className="trk-panel s1" y="36" width="1440" height="92" strokeWidth="3" />
        {/* the sway sits on an inner group: a CSS rotation on the translated group would swing it across the band */}
        <g transform="translate(380 82)"><g className="trk-sway">{lotus}</g></g>
        <g transform="translate(300 82) rotate(-18)">{feather(1.5)}</g>
        <g transform="translate(1140 82) rotate(18)">{feather(-1.5)}</g>
        <g transform="translate(1060 82)"><g className="trk-sway">{lotus}</g></g>
        <g transform="translate(120 82) rotate(-18)">{feather(1.5)}</g>
        <g transform="translate(1320 82) rotate(18)">{feather(-1.5)}</g>
        <path className="f4 sp" strokeWidth="3" d="M470,48 L970,48 Q998,48 998,82 Q998,116 970,116 L470,116 Q442,116 442,82 Q442,48 470,48 Z" />
        <path className="fk s1" strokeWidth="2" d="M476,54 L964,54 Q988,54 988,82 Q988,110 964,110 L476,110 Q452,110 452,82 Q452,54 476,54 Z" />
        <text className="trk-shadow f2" x="723" y="98" textAnchor="middle" textLength="470" lengthAdjust="spacingAndGlyphs">{text}</text>
        <text className="trk-word f1 ink-t" x="720" y="95" textAnchor="middle" textLength="470" lengthAdjust="spacingAndGlyphs">{text}</text>
        <rect y="134" width="1440" height="16" fill="url(#trk-chev)" />
        <rect y="150" width="1440" height="14" fill="url(#trk-bot)" />
      </svg>
    </div>
  );
}

/** A checkerboard that warps like cloth and melts: the bottom row of light squares runs into drips. */
export function CheckerDrips() {
  const cols = 36, rows = 4, w = 1440, cell = w / cols, rowH = 24;
  const warp = (x: number, y: number) => y + Math.sin((x / w) * Math.PI * 6) * 10 + Math.cos((x / w) * Math.PI * 10) * 5;
  const n = (v: number) => v.toFixed(1);
  const ink = (c: number) => (c % 5 === 0 ? "f1" : c % 7 === 2 ? "f2" : "fp");
  const squares: { points: string; cls: string }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2) continue; // dark squares are the ground showing through
      const x0 = c * cell, x1 = x0 + cell, y0 = r * rowH + 14, y1 = y0 + rowH;
      squares.push({
        points: `${n(x0)},${n(warp(x0, y0))} ${n(x1)},${n(warp(x1, y0))} ${n(x1)},${n(warp(x1, y1))} ${n(x0)},${n(warp(x0, y1))}`,
        cls: r === rows - 1 ? ink(c) : "fp",
      });
    }
  }
  const drips: { d: string; cls: string; drop?: { cx: string; cy: string } }[] = [];
  for (let c = 0; c < cols; c++) {
    if ((rows - 1 + c) % 2) continue;
    const x0 = c * cell, x1 = x0 + cell, mid = (x0 + x1) / 2;
    const b0 = warp(x0, rows * rowH + 14), b1 = warp(x1, rows * rowH + 14);
    const len = 18 + ((c * 29) % 48), tip = Math.max(b0, b1) + len;
    drips.push({
      d: `M${n(x0)},${n(b0 - 1)} L${n(x1)},${n(b1 - 1)} C${n(x1 - 4)},${n(b1 + len * 0.45)} ${n(mid + 9)},${n(tip)} ${n(mid)},${n(tip)} C${n(mid - 9)},${n(tip)} ${n(x0 + 4)},${n(b0 + len * 0.45)} ${n(x0)},${n(b0 - 1)} Z`,
      cls: ink(c),
      drop: c % 4 === 1 ? { cx: n(mid), cy: n(tip + 11) } : undefined,
    });
  }
  return (
    <div className="checker sec" data-sec="checker" aria-hidden="true">
      <svg viewBox="0 0 1440 176" preserveAspectRatio="xMidYMin slice">
        {squares.map((s) => <polygon key={s.points} className={s.cls} points={s.points} />)}
        {drips.map((d, i) => (
          <g key={d.d} className="chk-drip" style={{ "--i": String(i % 7) } as Vars}>
            <path className={d.cls} d={d.d} />
            {d.drop && <circle className={d.cls} cx={d.drop.cx} cy={d.drop.cy} r="3.5" />}
          </g>
        ))}
      </svg>
    </div>
  );
}
