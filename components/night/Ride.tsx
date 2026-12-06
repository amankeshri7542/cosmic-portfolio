"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { night, watchNight, type RideFrame } from "./night";

// The kite ride. The window opens until the night fills the screen, and the visitor flies a paper kite through it.
//
// - Steer with the arrow keys, WASD, or by dragging anywhere (the kite flies toward the finger or the cursor).
// - Sparks drift on the wind; fly through one to catch it.
// - Five large stars are the site's pages. Fly into one and press Enter (or its button) to open that page.
//   The same five are listed as ordinary buttons, so nobody has to fly to get anywhere.
// - Esc, or the Back button, closes the window again. The best run is kept on this device. Nothing is sent anywhere.
//
// The sky is the page's own canvas (components/night/NightSky): each frame it asks this component where the view
// is and where the kite is, and the paint parts round the kite. The kite, its tail, the sparks and the star labels
// are drawn on a 2D canvas above it.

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

type Row = { name: string; href: string; metres: number; turn: number; seen: boolean };

export default function Ride({ onExit }: { onExit: (href?: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const leave = useRef<(href?: string) => void>(() => {});
  const opener = useRef<HTMLElement | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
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
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = matchMedia("(pointer: coarse)").matches;
    // Who opened the ride: read once, before the page goes inert and drops focus. (In development React runs this
    // effect twice, and the second time the focused element is the ride itself.)
    if (!opener.current) {
      const a = document.activeElement as HTMLElement | null;
      opener.current = a && a !== document.body && !el.contains(a) ? a : document.querySelector<HTMLElement>(".nw-go button");
    }
    const hidden = Array.from(document.querySelectorAll<HTMLElement>("body > header, body > main, body > footer, .skip-link")).filter((n) => !n.inert);
    hidden.forEach((n) => (n.inert = true));
    html.classList.add("riding");
    const kickoff = requestAnimationFrame(() => setTouch(coarse));

    let saved = 0;
    try {
      saved = Number(localStorage.getItem("kite-best")) || 0;
    } catch {}
    const bestTimer = requestAnimationFrame(() => setBest(saved));

    // the four inks as numbers, read through a probe so any CSS colour syntax resolves
    const probe = document.createElement("i");
    // no transition on the probe: under reduced motion every property gets a 1 ms one, and a colour read
    // straight after it is set would return the colour before
    probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;transition:none!important";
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
    let clock = 0;

    // the kite starts in the middle of what the window was showing
    const k = { x: camX, y: camY, vx: 0.25, vy: 0.05, a: 0 };
    const places = PLACES.map((p) => ({ ...p, x: camX + p.dx, y: camY + p.dy, lit: 0, seen: false }));
    const marks = new Float32Array(24).fill(-1);
    const LINKS = 15, LINK = 0.0125; // the tail: a chain of short links, each dragged along by the one before
    const tail = Array.from({ length: LINKS }, (_, i) => ({ x: camX - i * LINK, y: camY }));
    type Spark = { x: number; y: number; ink: number; ph: number };
    const sparks: Spark[] = [];
    const bursts: { x: number; y: number; t: number; ink: number }[] = [];
    let rnd = 9973;
    const rand = () => ((rnd = (rnd * 16807) % 2147483647) - 1) / 2147483646;
    const spawn = (s: Spark, ahead: boolean) => {
      for (let tries = 0; tries < 8; tries++) {
        const speed = Math.hypot(k.vx, k.vy);
        const heading = speed > 0.1 && ahead ? Math.atan2(k.vy, k.vx) + (rand() - 0.5) * 2.2 : rand() * Math.PI * 2;
        const r = 0.75 + rand() * 0.95;
        s.x = k.x + Math.cos(heading) * r;
        s.y = k.y + Math.sin(heading) * r;
        if (places.every((p) => Math.hypot(p.x - s.x, p.y - s.y) > 0.3)) break;
      }
      s.ink = [0, 1, 3][Math.floor(rand() * 3)];
      s.ph = rand() * 6.28;
    };
    for (let i = 0; i < 14; i++) {
      const s = { x: 0, y: 0, ink: 0, ph: 0 };
      spawn(s, false);
      sparks.push(s);
    }
    let points = 0, nearNow = -1, hudClock = 0, steered = 0, tipGone = false;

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

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      const fade = open * open;
      ctx.globalAlpha = fade;

      // names under the stars
      ctx.font = "700 12px ui-monospace, 'SF Mono', Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      places.forEach((p, i) => {
        const x = sx(p.x), y = sy(p.y) + (0.203 / zoom) * vh + 16;
        if (x < -80 || x > vw + 80 || y < -40 || y > vh + 40) return;
        const label = (i === nearNow ? "↵ " : "") + p.name.toUpperCase();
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

      // sparks
      for (const s of sparks) {
        const x = sx(s.x), y = sy(s.y);
        if (x < -30 || x > vw + 30 || y < -30 || y > vh + 30) continue;
        const pulse = 1 + 0.18 * Math.sin(clock * 3 + s.ph);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 34 * pulse);
        g.addColorStop(0, ink(s.ink, 0.4));
        g.addColorStop(1, ink(s.ink, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - 40, y - 40, 80, 80);
        star8(x, y, 12 * pulse, clock * 0.8 + s.ph);
        ctx.fillStyle = inks[s.ink];
        ctx.strokeStyle = dark;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fill();
      }
      for (const b of bursts) {
        const x = sx(b.x), y = sy(b.y), u = b.t / 0.55;
        ctx.globalAlpha = fade * (1 - u);
        ctx.strokeStyle = inks[b.ink];
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 10 + u * 34, 0, 6.3);
        ctx.stroke();
        ctx.fillStyle = paper;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + 0.4;
          ctx.fillRect(x + Math.cos(a) * (14 + u * 44) - 2, y + Math.sin(a) * (14 + u * 44) - 2, 4, 4);
        }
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

      // its tail: a ribbon with bows
      if (tail.length > 2) {
        for (let i = 1; i < tail.length; i++) {
          const a = tail[i - 1], b = tail[i], u = i / tail.length;
          const wob = Math.sin(clock * 6 - i * 0.7) * 4 * u;
          ctx.strokeStyle = paper;
          ctx.globalAlpha = fade * (1 - u * 0.5);
          ctx.lineWidth = 3.4 * (1 - u * 0.5);
          ctx.beginPath();
          ctx.moveTo(sx(a.x), sy(a.y) + Math.sin(clock * 6 - (i - 1) * 0.7) * 4 * ((i - 1) / tail.length));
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
      }

      // the kite: a diamond in the four inks, with the site's hard shadow
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(-k.a + Math.sin(clock * 2.2) * 0.07);
      const quad = (pts: number[][], fill: string) => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      const N = [28, 0], L = [0, -18], T = [-25, 0], R = [0, 18], O = [0, 0];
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

    const step = (ms: number): RideFrame => {
      const dt = Math.min(ms, 50) / 1000;
      clock += dt;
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
      if (n > 0.1 && !tipGone && (steered += dt) > 5) {
        tipGone = true;
        setTip(false);
      }
      if (n > 1) {
        ix /= n;
        iy /= n;
      }
      if (phase !== "out") {
        k.vx += (ix * 2.0 + 0.05) * dt; // a light wind always leans on it
        k.vy += (iy * 2.0 + 0.03 * Math.sin(clock * 0.7)) * dt;
      }
      // a star holds the kite: it slows inside one and is drawn gently to the middle, so there is time to choose
      const held = nearNow >= 0 ? places[nearNow] : null;
      if (held && n < 0.2) {
        k.vx += (held.x - k.x) * 6 * dt;
        k.vy += (held.y - k.y) * 6 * dt;
      }
      const drag_ = Math.exp(-(held ? 4.2 : 1.55) * dt);
      k.vx *= drag_;
      k.vy *= drag_;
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

      // the view follows a little ahead of the kite
      const follow = 1 - Math.exp(-3.4 * dt);
      camX += (k.x + k.vx * 0.22 - camX) * follow;
      camY += (k.y + k.vy * 0.22 - camY) * follow;
      zoom += (rideZoom() - zoom) * (1 - Math.exp(-2.5 * dt));

      // sparks
      for (const s of sparks) {
        s.x += 0.02 * dt;
        const d = Math.hypot(s.x - k.x, s.y - k.y);
        if (d < 0.06 && phase === "fly") {
          bursts.push({ x: s.x, y: s.y, t: 0, ink: s.ink });
          points += 1;
          setScore(points);
          if (!tipGone) {
            tipGone = true;
            setTip(false);
          }
          spawn(s, true);
        } else if (d > 2.5) spawn(s, true);
      }
      for (let i = bursts.length - 1; i >= 0; i--) if ((bursts[i].t += dt) > 0.55) bursts.splice(i, 1);

      // stars
      let closest = -1;
      places.forEach((p, i) => {
        const d = Math.hypot(p.x - k.x, p.y - k.y);
        const inside = d < (i === nearNow ? REACH * 1.9 : REACH); // easier to stay than to arrive
        if (inside) closest = i;
        p.lit += ((inside || p.seen ? 1 : 0) - p.lit) * Math.min(1, dt * 4);
        if (inside && !p.seen && phase === "fly") {
          p.seen = true;
          points += 5;
          setScore(points);
          setSay(`You reached ${p.name}. Press Enter to open it.`);
        }
      });
      if (closest !== nearNow) {
        nearNow = closest;
        setNear(closest);
      }
      hudClock += dt;
      if (hudClock > 0.2) {
        hudClock = 0;
        setRows(places.map((p) => ({ name: p.name, href: p.href, metres: Math.round(Math.hypot(p.x - k.x, p.y - k.y) * METRES), turn: Math.atan2(-(p.y - k.y), p.x - k.x), seen: p.seen })));
      }

      draw();
      return { cam: [camX, camY], zoom, open, kite: [(k.x - camX) / zoom, (k.y - camY) / zoom, 0.034, 0.72 * open], marks: marksOut(), rate: 1 };
    };
    night.ride = (ms) => {
      try {
        return step(ms);
      } catch (err) {
        // a ride that fails must not take the sky down with it: close the window and hand the page back
        console.error(err);
        queueMicrotask(finish);
        return { cam: [camX, camY], zoom, open: 0, kite: [0, 0, 0, 0], marks: marksOut(), rate: 1 };
      }
    };
    night.kick();
    // if the sky stops (the graphics context is lost, or the device cannot keep up), hand the page straight back
    const unwatch = watchNight(() => {
      if (night.state !== "on") finish();
    });

    let done = false;
    function finish() {
      if (done) return;
      done = true;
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
      if (!done) {
        done = true;
        night.ride = null;
        night.kick();
        html.classList.remove("riding");
        hidden.forEach((n) => (n.inert = false));
      }
    };
  }, [onExit]);

  const here = near >= 0 ? rows[near] : null;
  const next = here ?? rows.filter((r) => !r.seen).sort((a, b) => a.metres - b.metres)[0] ?? [...rows].sort((a, b) => a.metres - b.metres)[0];

  return createPortal(
    <div ref={root} tabIndex={-1} className={`ride${closing ? " closing" : ""}${panels ? "" : " bare"}${here ? " here" : ""}${tip ? "" : " flown"}`} role="dialog" aria-modal="true" aria-label="Kite ride over the night sky" aria-describedby="ride-how" data-lenis-prevent>
      <canvas ref={canvas} className="ride-c" aria-hidden="true" />
      <div className="ride-top">
        <p className="ride-score">
          <span className="ride-star" aria-hidden="true">✺</span>
          <b>{score}</b>
          <span className="ride-pts">{score === 1 ? "point" : "points"}</span>
          {best > 0 && <span className="ride-best">best {Math.max(best, score)}</span>}
        </p>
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
          <p className="ride-tip" id="ride-how">Drag anywhere to steer. Catch the sparks. Fly into a star to open its page.</p>
        ) : (
          <>
            <div className="ride-keys" aria-hidden="true">
              <kbd data-k="up">↑</kbd>
              <kbd data-k="left">←</kbd>
              <kbd data-k="down">↓</kbd>
              <kbd data-k="right">→</kbd>
            </div>
            <p className="ride-tip" id="ride-how">Arrows or W A S D steer, or drag. Catch the sparks. Fly into a star and press Enter.</p>
          </>
        )}
      </div>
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
