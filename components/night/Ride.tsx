"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { night, watchNight, type RideFrame } from "./night";

// The kite ride. The window opens until the night fills the screen, and the visitor flies a paper kite through it.
//
// - Steer with the arrow keys, WASD, or by dragging anywhere (the kite flies toward the finger or the cursor).
// - Sparks drift on the wind. Catch them close together and a streak builds: each spark is worth more, and the
//   sky starts to turn strange (its colours slide round the wheel, the wind swells).
// - Now and then a prism appears. Catch it and for a few seconds the sky folds into a kaleidoscope round the
//   kite and everything is worth double.
// - Five large stars are the site's pages. Fly into one and press Enter (or its button) to open that page.
//   Visit all five and the clock stops: the best time is kept on this device. The same five are listed as
//   ordinary buttons, so nobody has to fly to get anywhere.
// - Esc, or the Back button, closes the window again. Nothing is sent anywhere.
//
// The sky is the page's own canvas (components/night/NightSky): each frame it asks this component where the view
// is, where the kite is and how strange things are. The kite, its tail, the sparks, the prism and the star labels
// are drawn on a 2D canvas above it. Under reduced motion the colour cycling and the kaleidoscope stay off.

export type Place = { name: string; href: string; ink: number; dx: number; dy: number };

const PLACES: Place[] = [
  { name: "Work", href: "/work", ink: 0, dx: 1.45, dy: 0.5 },
  { name: "About", href: "/about", ink: 1, dx: -1.3, dy: 0.95 },
  { name: "Blog", href: "/blogs", ink: 3, dx: 0.5, dy: -1.45 },
  { name: "Contact", href: "/contact", ink: 0, dx: -1.75, dy: -0.8 },
  { name: "Resume", href: "/resume", ink: 3, dx: 2.55, dy: -0.75 },
];
const INK_VARS = ["--c1", "--c2", "--c3", "--c4"];
const REACH = 0.12; // how close to a star counts as arriving, in sky units
const METRES = 100; // one sky unit reads as this many metres
const STREAK_WINDOW = 2.8; // seconds a streak survives without another spark
const PRISM_TIME = 9; // seconds the kaleidoscope lasts

type Row = { name: string; href: string; metres: number; turn: number; seen: boolean };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const multiplier = (streak: number) => (streak >= 15 ? 5 : streak >= 10 ? 4 : streak >= 6 ? 3 : streak >= 3 ? 2 : 1);

export default function Ride({ onExit }: { onExit: (href?: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const leave = useRef<(href?: string) => void>(() => {});
  const opener = useRef<HTMLElement | null>(null);
  const timeEl = useRef<HTMLSpanElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [mult, setMult] = useState(1);
  const [found, setFound] = useState(0);
  const [prism, setPrism] = useState(false);
  const [done, setDone] = useState<null | { seconds: number; record: boolean }>(null);
  const [near, setNear] = useState(-1);
  const [rows, setRows] = useState<Row[]>(() => PLACES.map((p) => ({ name: p.name, href: p.href, metres: Math.round(Math.hypot(p.dx, p.dy) * METRES), turn: 0, seen: false })));
  const [panels, setPanels] = useState(true);
  const [closing, setClosing] = useState(false);
  const [say, setSay] = useState("Kite ride. Arrow keys or W A S D steer. Escape goes back to the page.");
  const [touch, setTouch] = useState(false);
  const [tip, setTip] = useState(true);

  useEffect(() => {
    const el = root.current!;
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const html = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || html.dataset.motion === "off";
    const coarse = matchMedia("(pointer: coarse)").matches;
    // Who opened the ride: read once, before the page goes inert and drops focus. (In development React runs this
    // effect twice, and the second time the focused element is the ride itself.)
    if (!opener.current) {
      const a = document.activeElement as HTMLElement | null;
      opener.current = a && a !== document.body && !el.contains(a) ? a : document.querySelector<HTMLElement>(".nw-go button, .kite-b");
    }
    const hidden = Array.from(document.querySelectorAll<HTMLElement>("body > header, body > main, body > footer, .skip-link")).filter((n) => !n.inert);
    hidden.forEach((n) => (n.inert = true));
    html.classList.add("riding");
    const kickoff = requestAnimationFrame(() => setTouch(coarse));

    let saved = 0, savedTime = 0;
    try {
      saved = Number(localStorage.getItem("kite-best")) || 0;
      savedTime = Number(localStorage.getItem("kite-best-time")) || 0;
    } catch {}
    const bestTimer = requestAnimationFrame(() => setBest(saved));

    // The four inks as numbers, read through a probe so any CSS colour syntax resolves. Like the sky, the ride
    // uses the inks as first dealt (the probe resets them), so a star and its label never disagree.
    const probe = document.createElement("i");
    // no transition on the probe: under reduced motion every property gets a 1 ms one, and a colour read
    // straight after it is set would return the colour before
    probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;transition:none!important;--c1:initial;--c2:initial;--c3:initial;--c4:initial";
    el.append(probe);
    const rgbs = INK_VARS.map((name) => {
      probe.style.color = `var(${name})`;
      const css = getComputedStyle(probe).color;
      const m = (css.match(/[\d.]+/g) ?? ["212", "255", "58"]).map(Number);
      const k255 = css.startsWith("color(") ? 255 : 1;
      return [Math.round(m[0] * k255), Math.round(m[1] * k255), Math.round(m[2] * k255)];
    });
    probe.remove();
    const ink = (i: number, alpha = 1) => `rgba(${rgbs[i][0]}, ${rgbs[i][1]}, ${rgbs[i][2]}, ${alpha})`;
    const inks = rgbs.map((_, i) => ink(i));
    const paper = "#F5F2EA", dark = "#0A0A0F";
    const rainbow = (turn: number, alpha = 1) => `hsla(${Math.round((((turn % 1) + 1) % 1) * 360)}, 100%, 66%, ${alpha})`;

    // the view
    const v = night.view;
    let vw = window.innerWidth, vh = window.innerHeight, dpr = 1;
    const fit = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(vw * dpr);
      cv.height = Math.round(vh * dpr);
    };
    fit();
    const rideZoom = () => (vw < vh ? 1.4 : 1);
    let camX = v.camX, camY = v.camY, zoom = v.zoom || 1;
    let open = 0, phase: "in" | "fly" | "out" = "in";
    let leaving: string | undefined;
    let now = 0; // seconds since the ride opened

    // the kite starts in the middle of what the window was showing
    const k = { x: camX, y: camY, vx: 0.25, vy: 0.05, a: 0 };
    const places = PLACES.map((p) => ({ ...p, x: camX + p.dx, y: camY + p.dy, lit: 0, seen: false }));
    const marks = new Float32Array(24).fill(-1);
    const waves = new Float32Array(12);
    let waveAt = 0;
    const LINKS = 15, LINK = 0.0125; // the tail: a chain of short links, each dragged along by the one before
    const tail = Array.from({ length: LINKS }, (_, i) => ({ x: camX - i * LINK, y: camY }));
    const echoes: { x: number; y: number; a: number; t: number }[] = []; // afterimages, when things get strange
    let echoClock = 0;
    type Spark = { x: number; y: number; ink: number; ph: number; big: boolean };
    const sparks: Spark[] = [];
    const bursts: { x: number; y: number; t: number; ink: number; big: boolean }[] = [];
    const floats: { x: number; y: number; t: number; text: string; turn: number }[] = [];
    let rnd = 9973;
    const rand = () => ((rnd = (rnd * 16807) % 2147483647) - 1) / 2147483646;
    const ahead = (nearest: number, far: number, spread: number) => {
      const speed = Math.hypot(k.vx, k.vy);
      const heading = speed > 0.1 ? Math.atan2(k.vy, k.vx) + (rand() - 0.5) * spread : rand() * Math.PI * 2;
      const r = nearest + rand() * (far - nearest);
      return { x: k.x + Math.cos(heading) * r, y: k.y + Math.sin(heading) * r };
    };
    const clear = (x: number, y: number) => places.every((p) => Math.hypot(p.x - x, p.y - y) > 0.3);
    const spawn = (s: Spark, forward: boolean) => {
      for (let tries = 0; tries < 8; tries++) {
        const at = ahead(0.7, 1.6, forward ? 2.2 : 6.3);
        s.x = at.x;
        s.y = at.y;
        if (clear(s.x, s.y)) break;
      }
      s.ink = [0, 1, 3][Math.floor(rand() * 3)];
      s.ph = rand() * 6.28;
      s.big = rand() < 0.14;
    };
    for (let i = 0; i < 18; i++) {
      const s = { x: 0, y: 0, ink: 0, ph: 0, big: false };
      spawn(s, false);
      sparks.push(s);
    }
    // the prism: one at a time, a little way off, every so often
    const gem = { x: 0, y: 0, alive: false, next: 7 };
    let prismClock = 0, kal = 0, trip = 0;
    let points = 0, streak = 0, streakClock = 0, multNow = 1;
    let nearNow = -1, hudClock = 0, steered = 0, tipGone = false;
    let started = 0, foundNow = 0, finished = false, finale = 0;

    // input
    const keys = new Set<string>();
    let drag: { x: number; y: number } | null = null;
    const MAP: Record<string, string> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
    const cap = (name: string, on: boolean) => el.querySelector(`[data-k="${name}"]`)?.classList.toggle("on", on);
    let backstop = 0;
    const exit = (href?: string) => {
      if (phase === "out") return;
      phase = "out";
      leaving = href;
      setClosing(true);
      backstop = window.setTimeout(() => finish(), 1100); // if no frame comes to close the window, close it anyway
      try {
        if (points > saved) localStorage.setItem("kite-best", String(points));
      } catch {}
    };
    leave.current = exit;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const dir = MAP[e.code];
      if (dir) {
        e.preventDefault();
        keys.add(dir);
        cap(dir, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        exit();
      } else if (e.key === "Enter" && nearNow >= 0 && !(e.target as HTMLElement).closest("button, a")) {
        e.preventDefault();
        exit(places[nearNow].href);
      } else if (e.code === "KeyH") {
        setPanels((p) => !p);
      } else if (e.key === "Tab") {
        // keep focus inside the ride
        const stops = Array.from(el.querySelectorAll<HTMLElement>("button:not([disabled])")).filter((b) => b.offsetParent !== null);
        if (!stops.length) return;
        const i = stops.indexOf(document.activeElement as HTMLElement), count = stops.length;
        e.preventDefault();
        stops[i < 0 ? (e.shiftKey ? count - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + count) % count].focus();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = MAP[e.code];
      if (dir) {
        keys.delete(dir);
        cap(dir, false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button, a")) return;
      drag = { x: e.clientX, y: e.clientY };
      cv.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (drag) drag = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => (drag = null);
    const onBlur = () => {
      keys.forEach((d) => cap(d, false));
      keys.clear();
      drag = null;
    };
    window.addEventListener("keydown", onKey, true); // capture: the ride sees keys before the page's own shortcuts
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", fit);
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", onUp);
    el.focus(); // the ride itself takes focus, not a button, so Enter is free to mean "open this star"

    // sky units -> screen pixels
    const sx = (x: number) => vw / 2 + ((x - camX) / zoom) * vh;
    const sy = (y: number) => vh / 2 - ((y - camY) / zoom) * vh;

    const star8 = (x: number, y: number, r: number, turn: number) => {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const rr = i % 2 ? r * 0.42 : r;
        const a = turn + (i * Math.PI) / 8;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
    };
    const N = [28, 0], L = [0, -18], T = [-25, 0], R = [0, 18], O = [0, 0];
    const quad = (pts: number[][], fill: string) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      const fade = open * open;
      ctx.globalAlpha = fade;
      const strange = reduce ? 0 : trip;

      // names under the stars
      ctx.font = "700 12px ui-monospace, 'SF Mono', Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      places.forEach((p, i) => {
        const x = sx(p.x), y = sy(p.y) + (0.203 / zoom) * vh + 16;
        if (x < -80 || x > vw + 80 || y < -40 || y > vh + 40) return;
        const label = (i === nearNow ? "↵ " : p.seen ? "✓ " : "") + p.name.toUpperCase();
        const w = ctx.measureText(label).width + 22;
        ctx.fillStyle = "rgba(10, 10, 15, 0.86)";
        ctx.strokeStyle = inks[p.ink];
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 13, w, 26, 13);
        else ctx.rect(x - w / 2, y - 13, w, 26);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.seen ? inks[p.ink] : paper;
        ctx.fillText(label, x, y + 0.5);
      });

      // sparks: small ones, and the odd large one worth three
      for (const s of sparks) {
        const x = sx(s.x), y = sy(s.y);
        if (x < -40 || x > vw + 40 || y < -40 || y > vh + 40) continue;
        const pulse = 1 + 0.18 * Math.sin(now * 3 + s.ph);
        const size = (s.big ? 18 : 12) * pulse;
        const fill = strange > 0.25 ? rainbow(now * 0.35 + s.ph, 1) : inks[s.ink];
        const g = ctx.createRadialGradient(x, y, 0, x, y, size * 2.9);
        g.addColorStop(0, strange > 0.25 ? rainbow(now * 0.35 + s.ph, 0.45) : ink(s.ink, 0.4));
        g.addColorStop(1, ink(s.ink, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - size * 3, y - size * 3, size * 6, size * 6);
        star8(x, y, size, now * 0.8 + s.ph);
        ctx.fillStyle = fill;
        ctx.strokeStyle = dark;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fill();
        if (s.big) {
          star8(x, y, size * 0.42, -now * 1.2 + s.ph);
          ctx.fillStyle = paper;
          ctx.fill();
        }
      }

      // the prism: a turning diamond that throws rays
      if (gem.alive) {
        const x = sx(gem.x), y = sy(gem.y);
        if (x > -80 && x < vw + 80 && y > -80 && y < vh + 80) {
          const beat = 1 + 0.12 * Math.sin(now * 4);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(now * 0.6);
          for (let i = 0; i < 6; i++) {
            ctx.rotate(Math.PI / 3);
            ctx.strokeStyle = rainbow(i / 6 + now * 0.2, 0.75);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(24 * beat, 0);
            ctx.lineTo(44 * beat, 0);
            ctx.stroke();
          }
          const sides = [[0, -20], [15, 0], [0, 20], [-15, 0]];
          sides.forEach((a, i) => {
            const b = sides[(i + 1) % 4];
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(a[0] * beat, a[1] * beat);
            ctx.lineTo(b[0] * beat, b[1] * beat);
            ctx.closePath();
            ctx.fillStyle = rainbow(i / 4 + now * 0.3);
            ctx.fill();
          });
          ctx.beginPath();
          sides.forEach(([px, py], i) => (i ? ctx.lineTo(px * beat, py * beat) : ctx.moveTo(px * beat, py * beat)));
          ctx.closePath();
          ctx.strokeStyle = dark;
          ctx.lineWidth = 3;
          ctx.lineJoin = "round";
          ctx.stroke();
          ctx.restore();
        }
      }

      for (const b of bursts) {
        const x = sx(b.x), y = sy(b.y), u = b.t / 0.55;
        ctx.globalAlpha = fade * (1 - u);
        ctx.strokeStyle = inks[b.ink];
        ctx.lineWidth = b.big ? 5 : 3;
        ctx.beginPath();
        ctx.arc(x, y, 10 + u * (b.big ? 60 : 34), 0, 6.3);
        ctx.stroke();
        ctx.fillStyle = paper;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + 0.4;
          ctx.fillRect(x + Math.cos(a) * (14 + u * 44) - 2, y + Math.sin(a) * (14 + u * 44) - 2, 4, 4);
        }
      }
      // what a catch was worth, drifting up
      ctx.font = "900 20px ui-sans-serif, system-ui, sans-serif";
      for (const f of floats) {
        const u = f.t / 0.9;
        ctx.globalAlpha = fade * (1 - u * u);
        const x = sx(f.x), y = sy(f.y) - 26 - u * 34;
        ctx.lineWidth = 5;
        ctx.strokeStyle = dark;
        ctx.strokeText(f.text, x, y);
        ctx.fillStyle = f.turn >= 0 ? rainbow(f.turn + now * 0.4) : paper;
        ctx.fillText(f.text, x, y);
      }
      ctx.globalAlpha = fade;

      // the kite's string, running down to whoever is holding it
      const kx = sx(k.x), ky = sy(k.y);
      ctx.strokeStyle = "rgba(245, 242, 234, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.quadraticCurveTo(kx - 40 - k.vx * 60, ky + vh * 0.3, vw * 0.5 - 60, vh + 20);
      ctx.stroke();

      // afterimages of the kite, when things get strange
      if (strange > 0.2) {
        echoes.forEach((e, i) => {
          ctx.save();
          ctx.globalAlpha = fade * strange * 0.5 * Math.max(0, 1 - e.t / 0.7);
          ctx.translate(sx(e.x), sy(e.y));
          ctx.rotate(-e.a);
          quad([N, L, T, R], rainbow(i / 7 + now * 0.5));
          ctx.restore();
        });
        ctx.globalAlpha = fade;
      }

      // its tail: a ribbon with bows
      for (let i = 1; i < tail.length; i++) {
        const a = tail[i - 1], b = tail[i], u = i / tail.length;
        const wob = Math.sin(now * 6 - i * 0.7) * 4 * u;
        ctx.strokeStyle = strange > 0.3 ? rainbow(u + now * 0.6) : paper;
        ctx.globalAlpha = fade * (1 - u * 0.5);
        ctx.lineWidth = 3.4 * (1 - u * 0.5);
        ctx.beginPath();
        ctx.moveTo(sx(a.x), sy(a.y) + Math.sin(now * 6 - (i - 1) * 0.7) * 4 * ((i - 1) / tail.length));
        ctx.lineTo(sx(b.x), sy(b.y) + wob);
        ctx.stroke();
        if (i % 4 === 3) {
          ctx.fillStyle = inks[[1, 0, 3][Math.floor(i / 4) % 3]];
          const bx = sx(b.x), by = sy(b.y) + wob;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx - 7, by - 6);
          ctx.lineTo(bx - 7, by + 6);
          ctx.closePath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + 7, by - 6);
          ctx.lineTo(bx + 7, by + 6);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalAlpha = fade;

      // the kite: a diamond in the four inks, with the site's hard shadow
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(-k.a + Math.sin(now * 2.2) * 0.07);
      ctx.save();
      ctx.translate(4, 4);
      quad([N, L, T, R], paper);
      ctx.restore();
      quad([N, L, O], inks[0]);
      quad([N, O, R], inks[1]);
      quad([L, T, O], inks[2]);
      quad([O, T, R], inks[3]);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      [N, L, T, R].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.moveTo(N[0], 0);
      ctx.lineTo(T[0], 0);
      ctx.moveTo(0, L[1]);
      ctx.lineTo(0, R[1]);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const marksOut = () => {
      places.forEach((p, i) => marks.set([p.x, p.y, p.lit, p.ink], i * 4));
      return marks;
    };
    const ring = (x: number, y: number, strength: number) => {
      waves.set([x, y, 0, strength], waveAt * 4);
      waveAt = (waveAt + 1) % 3;
    };
    const award = (worth: number, x: number, y: number, special = false) => {
      points += worth;
      setScore(points);
      floats.push({ x, y, t: 0, text: `+${worth}`, turn: special || multNow > 1 ? rand() : -1 });
    };

    const step = (ms: number): RideFrame => {
      const dt = Math.min(ms, 50) / 1000;
      now += dt;
      // the window opens, then closes
      const span = reduce ? 0.001 : phase === "out" ? 0.6 : 0.95;
      if (phase === "in") {
        open = Math.min(1, open + dt / span);
        if (open >= 1) phase = "fly";
      } else if (phase === "out") {
        open = Math.max(0, open - dt / span);
        if (open <= 0) queueMicrotask(finish);
      }

      // steer
      let ix = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
      let iy = (keys.has("up") ? 1 : 0) - (keys.has("down") ? 1 : 0);
      if (drag) {
        const dx = drag.x - sx(k.x), dy = sy(k.y) - drag.y, d = Math.hypot(dx, dy);
        if (d > 22) {
          const m = Math.min(1, d / 170);
          ix = (dx / d) * m;
          iy = (dy / d) * m;
        }
      }
      const n = Math.hypot(ix, iy);
      if (n > 0.1) {
        if (!started && phase === "fly") started = now;
        if (!tipGone && (steered += dt) > 5) {
          tipGone = true;
          setTip(false);
        }
      }
      if (n > 1) {
        ix /= n;
        iy /= n;
      }
      const thrust = prismClock > 0 ? 2.5 : 2.0; // the prism lends a little speed
      if (phase !== "out") {
        k.vx += (ix * thrust + 0.05) * dt; // a light wind always leans on it
        k.vy += (iy * thrust + 0.03 * Math.sin(now * 0.7)) * dt;
      }
      // a star holds the kite: it slows inside one and is drawn gently to the middle, so there is time to choose
      const held = nearNow >= 0 ? places[nearNow] : null;
      if (held && n < 0.2) {
        k.vx += (held.x - k.x) * 6 * dt;
        k.vy += (held.y - k.y) * 6 * dt;
      }
      const slowing = Math.exp(-(held ? 4.2 : 1.55) * dt);
      k.vx *= slowing;
      k.vy *= slowing;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      const speed = Math.hypot(k.vx, k.vy);
      if (speed > 0.04) {
        let d = Math.atan2(k.vy, k.vx) - k.a;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        k.a += d * Math.min(1, dt * 7);
      }
      tail[0].x = k.x - Math.cos(k.a) * 0.027 * zoom;
      tail[0].y = k.y - Math.sin(k.a) * 0.027 * zoom;
      for (let i = 1; i < LINKS; i++) {
        const a = tail[i - 1], b = tail[i];
        b.x -= 0.05 * dt; // the wind and its own weight pull it back and down a little
        b.y -= 0.035 * dt;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        b.x = a.x + (dx / d) * LINK * zoom;
        b.y = a.y + (dy / d) * LINK * zoom;
      }
      if ((echoClock += dt) > 0.09) {
        echoClock = 0;
        echoes.unshift({ x: k.x, y: k.y, a: k.a, t: 0 });
        if (echoes.length > 7) echoes.pop();
      }
      for (const e of echoes) e.t += dt;

      // the streak runs out; the strangeness follows it, and peaks with the prism and at the end
      if (streakClock > 0 && (streakClock -= dt) <= 0) {
        streak = 0;
        if (multNow !== 1) setMult((multNow = 1));
      }
      if (prismClock > 0 && (prismClock -= dt) <= 0) {
        setPrism(false);
        setSay("The prism has faded.");
      }
      if (finale > 0 && (finale -= dt) <= 0) setDone(null); // the card steps aside when the finale is over
      const wild = prismClock > 0 || finale > 0;
      const wantTrip = wild ? 1 : Math.min(0.72, streak / 14);
      trip += (wantTrip - trip) * Math.min(1, dt * (wantTrip > trip ? 2.2 : 0.7));
      kal += ((wild ? 1 : 0) - kal) * Math.min(1, dt * 1.6);
      for (let i = 0; i < 3; i++) if (waves[i * 4 + 3] > 0 && (waves[i * 4 + 2] += dt) > 2.4) waves[i * 4 + 3] = 0;

      // the view follows a little ahead of the kite, and breathes when things are strange
      const follow = 1 - Math.exp(-3.4 * dt);
      camX += (k.x + k.vx * 0.22 - camX) * follow;
      camY += (k.y + k.vy * 0.22 - camY) * follow;
      const breath = reduce ? 1 : 1 + 0.05 * trip * Math.sin(now * 1.7);
      zoom += (rideZoom() * breath - zoom) * (1 - Math.exp(-2.5 * dt));

      // sparks
      for (const s of sparks) {
        s.x += 0.02 * dt;
        const d = Math.hypot(s.x - k.x, s.y - k.y);
        if (d < (s.big ? 0.075 : 0.06) && phase === "fly") {
          bursts.push({ x: s.x, y: s.y, t: 0, ink: s.ink, big: s.big });
          ring(s.x, s.y, s.big ? 1 : 0.6);
          streak += 1;
          streakClock = STREAK_WINDOW;
          const m = multiplier(streak);
          if (m !== multNow) {
            setMult((multNow = m));
            if (m > 1) setSay(`Streak. Sparks are worth ${m} times as much.`);
          }
          award((s.big ? 3 : 1) * m * (prismClock > 0 ? 2 : 1), s.x, s.y);
          if (!tipGone) {
            tipGone = true;
            setTip(false);
          }
          spawn(s, true);
        } else if (d > 2.5) spawn(s, true);
      }
      for (let i = bursts.length - 1; i >= 0; i--) if ((bursts[i].t += dt) > 0.55) bursts.splice(i, 1);
      for (let i = floats.length - 1; i >= 0; i--) if ((floats[i].t += dt) > 0.9) floats.splice(i, 1);

      // the prism
      if (!gem.alive && phase === "fly" && prismClock <= 0 && now > gem.next) {
        for (let tries = 0; tries < 8; tries++) {
          const at = ahead(1.0, 1.5, 1.6);
          gem.x = at.x;
          gem.y = at.y;
          if (clear(gem.x, gem.y)) break;
        }
        gem.alive = true;
      }
      if (gem.alive) {
        const d = Math.hypot(gem.x - k.x, gem.y - k.y);
        if (d < 0.085 && phase === "fly") {
          gem.alive = false;
          gem.next = now + PRISM_TIME + 14 + rand() * 8;
          prismClock = PRISM_TIME;
          setPrism(true);
          ring(gem.x, gem.y, 1.4);
          bursts.push({ x: gem.x, y: gem.y, t: 0, ink: 1, big: true });
          award(10, gem.x, gem.y, true);
          setSay(`Prism. Everything is worth double for ${PRISM_TIME} seconds.`);
        } else if (d > 3.2) {
          gem.alive = false;
          gem.next = now + 6;
        }
      }

      // stars
      let closest = -1;
      places.forEach((p, i) => {
        const d = Math.hypot(p.x - k.x, p.y - k.y);
        const inside = d < (i === nearNow ? REACH * 1.9 : REACH); // easier to stay than to arrive
        if (inside) closest = i;
        p.lit += ((inside || p.seen ? 1 : 0) - p.lit) * Math.min(1, dt * 4);
        if (inside && !p.seen && phase === "fly") {
          p.seen = true;
          foundNow += 1;
          setFound(foundNow);
          ring(p.x, p.y, 1.2);
          award(5 * (prismClock > 0 ? 2 : 1), p.x, p.y, true);
          setSay(`You reached ${p.name}. Press Enter to open it. ${foundNow} of ${places.length} stars found.`);
          if (foundNow === places.length && !finished) {
            finished = true;
            finale = 7;
            const seconds = Math.max(1, Math.round(now - (started || now)));
            const record = !savedTime || seconds < savedTime;
            try {
              if (record) localStorage.setItem("kite-best-time", String(seconds));
            } catch {}
            award(25, k.x, k.y, true);
            setDone({ seconds, record });
            setSay(`All five stars found in ${clock(seconds)}.`);
          }
        }
      });
      if (closest !== nearNow) {
        nearNow = closest;
        setNear(closest);
      }
      if ((hudClock += dt) > 0.2) {
        hudClock = 0;
        setRows(places.map((p) => ({ name: p.name, href: p.href, metres: Math.round(Math.hypot(p.x - k.x, p.y - k.y) * METRES), turn: Math.atan2(-(p.y - k.y), p.x - k.x), seen: p.seen })));
        if (timeEl.current && !finished) timeEl.current.textContent = clock(started ? now - started : 0);
      }

      draw();
      return {
        cam: [camX, camY],
        zoom,
        open,
        kite: [(k.x - camX) / zoom, (k.y - camY) / zoom, 0.034, 0.72 * open],
        marks: marksOut(),
        rate: 1 + 2.2 * trip,
        trip: trip * open,
        kal: kal * open,
        waves,
      };
    };
    night.ride = (ms) => {
      try {
        return step(ms);
      } catch (err) {
        // a ride that fails must not take the sky down with it: close the window and hand the page back
        console.error(err);
        queueMicrotask(finish);
        return { cam: [camX, camY], zoom, open: 0, kite: [0, 0, 0, 0], marks: marksOut(), rate: 1, trip: 0, kal: 0, waves };
      }
    };
    night.kick();
    // Development only (the bundler drops this from the site): lets a script see where things are, so the ride can
    // be flown and photographed without a hand on the keys.
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __ride?: unknown }).__ride = {
        peek: () => ({ k, kx: sx(k.x), ky: sy(k.y), sparks, gem, places, points, streak, prism: prismClock > 0, found: foundNow, trip, kal, now }),
      };
    }
    // if the sky stops (the graphics context is lost, or the device cannot keep up), hand the page straight back
    const unwatch = watchNight(() => {
      if (night.state !== "on") finish();
    });

    let over = false;
    function finish() {
      if (over) return;
      over = true;
      clearTimeout(backstop);
      night.ride = null;
      night.kick();
      html.classList.remove("riding");
      hidden.forEach((n) => (n.inert = false));
      onExit(leaving);
      if (!leaving) opener.current?.focus?.();
    }

    return () => {
      unwatch();
      if (process.env.NODE_ENV !== "production") delete (window as unknown as { __ride?: unknown }).__ride;
      clearTimeout(backstop);
      cancelAnimationFrame(kickoff);
      cancelAnimationFrame(bestTimer);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", fit);
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointercancel", onUp);
      if (!over) {
        over = true;
        night.ride = null;
        night.kick();
        html.classList.remove("riding");
        hidden.forEach((n) => (n.inert = false));
      }
    };
  }, [onExit]);

  const here = near >= 0 ? rows[near] : null;
  const next = here ?? rows.filter((r) => !r.seen).sort((a, b) => a.metres - b.metres)[0] ?? [...rows].sort((a, b) => a.metres - b.metres)[0];
  const state = `ride${closing ? " closing" : ""}${panels ? "" : " bare"}${here ? " here" : ""}${tip ? "" : " flown"}${prism ? " prism" : ""}`;

  return createPortal(
    <div ref={root} tabIndex={-1} className={state} role="dialog" aria-modal="true" aria-label="Kite ride over the night sky" aria-describedby="ride-how" data-lenis-prevent>
      <canvas ref={canvas} className="ride-c" aria-hidden="true" />
      <div className="ride-top">
        <div className="ride-left">
          <p className="ride-score">
            <span className="ride-star" aria-hidden="true">✺</span>
            <b>{score}</b>
            <span className="ride-pts">{score === 1 ? "point" : "points"}</span>
            {mult > 1 && <span className="ride-mult" key={mult}>×{mult}<span className="sr"> streak</span></span>}
            {best > 0 && <span className="ride-best">best {Math.max(best, score)}</span>}
          </p>
          <p className="ride-prog">
            <span aria-hidden="true">★</span> {found}/{PLACES.length}<span className="sr"> stars found</span>
            <span className="ride-time" ref={timeEl}>0:00</span>
          </p>
        </div>
        <p className="ride-dest">
          {here ? <i aria-hidden="true" className="dot" /> : <i aria-hidden="true" style={{ rotate: `${next.turn}rad` }}>→</i>}
          <span>{next.name}</span>
          <span className="ride-m">{here ? "here" : `${next.metres} m`}</span>
        </p>
        <div className="ride-btns">
          <button type="button" className="ride-b" onClick={() => setPanels((p) => !p)}>{panels ? "Hide panels" : "Show panels"}</button>
          <button type="button" className="ride-b solid" onClick={() => leave.current()}>Back to the page <kbd>Esc</kbd></button>
        </div>
      </div>
      {prism && <p className="ride-prism" aria-hidden="true"><span>Prism</span> everything ×2<i /></p>}
      <div className="ride-side">
        <p className="ride-h">Stars to visit</p>
        <ul role="list">
          {rows.map((r) => (
            <li key={r.href}>
              <button type="button" className={r.seen ? "ride-p seen" : "ride-p"} onClick={() => leave.current(r.href)}>
                <span className="ride-pn">{r.name}</span>
                <span className="ride-m">{r.metres} m</span>
                <i aria-hidden="true" style={{ rotate: `${r.turn}rad` }}>→</i>
                <span className="sr">. Open the {r.name} page</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="ride-foot">
        {touch ? (
          <p className="ride-tip" id="ride-how">Drag to steer. Catch sparks in a row for a streak, find the prism, visit all five stars.</p>
        ) : (
          <>
            <div className="ride-keys" aria-hidden="true">
              <kbd data-k="up">↑</kbd>
              <kbd data-k="left">←</kbd>
              <kbd data-k="down">↓</kbd>
              <kbd data-k="right">→</kbd>
            </div>
            <p className="ride-tip" id="ride-how">Arrows or W A S D steer, or drag. Catch sparks in a row for a streak, find the prism, visit all five stars.</p>
          </>
        )}
      </div>
      {done && !closing && (
        <div className="ride-done" role="status">
          <p className="ride-done-t">All five stars</p>
          <p>in <b>{clock(done.seconds)}</b>{done.record ? ". Your best yet." : "."}</p>
          <button type="button" className="ride-b" onClick={() => setDone(null)}>Keep flying</button>
        </div>
      )}
      {here && !closing && (
        <div className="ride-here">
          <p>You reached <b>{here.name}</b>.</p>
          <button type="button" className="cta cta-main cta-sm" onClick={() => leave.current(here.href)}>Open {here.name} <kbd>↵</kbd></button>
        </div>
      )}
      <p className="sr" aria-live="polite">{say}</p>
    </div>,
    document.body,
  );
}
