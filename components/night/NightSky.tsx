"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { FRAG, VERT } from "./shader";
import { PARALLAX, night, setNightState, skyFor } from "./night";

// The painted night behind every page: one WebGL 2 canvas, fixed to the viewport, drawn by components/night/shader.
//
// It is decoration and behaves like it:
// - nothing waits on it: it starts when the page is idle, compiles off the main thread where the browser can,
//   and fades in once its first frame is down. Without WebGL 2 the page is exactly what it was before;
// - it draws a fixed budget of pixels however large the screen is, 24 to 30 times a second, and not at all while
//   the tab is hidden;
// - behind the reading column its light is held under a ceiling, and the canvas is blended with "lighten" over
//   the page's own glows, so it can only show where it is brighter than what is there: text keeps its contrast;
// - "Pause motion" and prefers-reduced-motion stop the clock and the parallax: the sky becomes a still picture
//   that is redrawn only when something on the page moves across it;
// - a device that cannot keep up gets one coat of paint instead of two, then fewer pixels, then a still picture.
//
// The page takes part in it. The portrait and the cursor sit in the stream like stones and the paint flows round
// them; a framed opening on the page (night.windowEl) shows the sky at full strength; the kite ride (night.ride)
// borrows the whole canvas.

const INKS = ["--c1", "--c2", "--c3", "--c4"];

function rgb(css: string): [number, number, number] {
  const m = css.match(/[\d.]+/g);
  if (!m || m.length < 3) return [0.48, 0.56, 1];
  const k = css.startsWith("color(") ? 1 : 1 / 255; // "color(srgb r g b)" is 0..1, "rgb(r, g, b)" is 0..255
  return [Number(m[0]) * k, Number(m[1]) * k, Number(m[2]) * k];
}

export function NightSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  const path = usePathname();
  const route = useRef({ path, changed: true });

  useEffect(() => {
    route.current = { path, changed: true };
    night.kick();
  }, [path]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Only on real graphics hardware. Where WebGL would be drawn in software (no graphics card, a blocked driver,
    // some virtual machines and remote desktops) this shader would peg the processor, so the browser is asked to
    // refuse, and the renderer's name is checked as well. Those visitors get the page as it was.
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    const renderer = () => {
      if (!gl) return "";
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      return `${gl.getParameter(gl.RENDERER)} ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""}`;
    };
    if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer())) {
      setNightState("off");
      return;
    }

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, fs);
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    gl.linkProgram(prog);

    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)").matches;
    const still = () => reduce.matches || root.dataset.motion === "off";

    // Palette colours go through a probe element, so any CSS colour syntax resolves to plain numbers.
    // The probe resets the four inks to their registered starting values: tapping the portrait deals the inks
    // round the page, but the night stays the night (a sky carried by lime or orange dims to olive and brown).
    const probe = document.createElement("i");
    // no transition on the probe: under reduced motion every property gets a 1 ms one, and a colour read
    // straight after it is set would return the colour before
    probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;transition:none!important;--c1:initial;--c2:initial;--c3:initial;--c4:initial";
    canvas.after(probe);

    const U: Record<string, WebGLUniformLocation | null> = {};
    const readInks = () => {
      const flat: number[] = [];
      for (const name of INKS) {
        probe.style.color = `var(${name})`;
        flat.push(...rgb(getComputedStyle(probe).color));
      }
      gl.uniform3fv(U.u_ink, flat);
    };

    // pixels drawn per frame, whatever the size of the screen: phones, tablets, everything else
    let budget = coarse ? (Math.min(window.innerWidth, window.innerHeight) >= 700 ? 700_000 : 420_000) : 880_000;
    let detail = 1;
    let vw = 0, vh = 0;
    const size = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      // up to the budget, and never finer than the screen's own pixels (or twice CSS pixels, which is plenty for paint)
      const k = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (vw * vh)));
      canvas.width = Math.max(2, Math.round(vw * k));
      canvas.height = Math.max(2, Math.round(vh * k));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.u_res, canvas.width, canvas.height);
    };

    // view units: the origin is the middle of the screen, one unit is the screen's height, y points up
    const vx = (x: number) => (x - vw / 2) / vh;
    const vy = (y: number) => (vh / 2 - y) / vh;

    let raf = 0, last = 0, clock = 40, started = false, dead = false, dirty = true;
    let camX = 0, camY = 0, zoom = 1, open = 0;
    let slow = 0, frames = 0;
    let portrait: HTMLElement | null = null;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, s: 0, seen: 0 };
    // which of the things we measure are on screen: their rectangles are only read while they are
    const seen = new WeakMap<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      wake();
    });
    let watchedWindow: HTMLElement | null = null;
    let base: [number, number] = [0, 0];
    const spots = new Float32Array(12);
    const noMarks = new Float32Array(24).fill(-1);
    const noWaves = new Float32Array(12);
    const hole = [0, 0, 0, 0];

    const frame = (dt: number) => {
      const quiet = still();
      const ride = night.ride;
      if (route.current.changed) {
        route.current.changed = false;
        if (portrait) io.unobserve(portrait);
        portrait = document.querySelector<HTMLElement>(".halo");
        if (portrait) io.observe(portrait);
        base = skyFor(route.current.path) as [number, number];
        if (quiet || !started) camX = base[0];
      }
      // more sky on a tall, narrow screen, so there is always a star or two in view
      const restZoom = vw < vh ? 1.5 : 1.08;
      const [baseX, baseY] = base;
      spots.fill(0);
      let marks: Float32Array = noMarks;
      let rate = 0.42;
      let halo = 0;
      let trip = 0, kal = 0;
      let waves: Float32Array = noWaves;

      if (ride) {
        const f = ride(dt);
        [camX, camY] = f.cam;
        zoom = f.zoom;
        open = f.open;
        spots.set(f.kite, 0);
        marks = f.marks;
        rate = f.rate;
        trip = quiet ? 0 : f.trip;
        kal = quiet ? 0 : f.kal;
        waves = f.waves;
      } else {
        const targetY = baseY - (quiet ? 0 : (PARALLAX * restZoom * window.scrollY) / vh);
        const ease = quiet ? 1 : 1 - Math.pow(0.001, dt / 1000);
        camX += (baseX - camX) * ease * 0.5;
        camY += (targetY - camY) * Math.min(1, ease * 2.2);
        zoom += (restZoom - zoom) * ease;
        open += (0 - open) * Math.min(1, ease * 2);
        if (portrait?.isConnected && seen.get(portrait)) {
          const r = portrait.getBoundingClientRect();
          if (r.bottom > 0 && r.top < vh) {
            spots.set([vx(r.left + r.width / 2), vy(r.top + r.height / 2), (r.width * 0.39) / vh, 0.62], 0);
            // painted rings only where the portrait stands beside the text, not stacked among it
            if (r.left > vw * 0.5) halo = 1;
          }
        }
        // the cursor is a small stone that fades in while it moves and out when it rests
        ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt / 90);
        ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt / 90);
        const want = !quiet && performance.now() - ptr.seen < 1600 ? 0.55 : 0;
        ptr.s += (want - ptr.s) * Math.min(1, dt / 420);
        if (ptr.s > 0.01) spots.set([vx(ptr.x), vy(ptr.y), 34 / vh, ptr.s], 4);
      }
      if (!quiet) clock += (dt / 1000) * rate;

      // the window: on the page it is the framed opening; during the ride it grows to the whole screen
      const el = night.windowEl;
      if (el !== watchedWindow) {
        if (watchedWindow) io.unobserve(watchedWindow);
        watchedWindow = el;
        if (el) io.observe(el);
      }
      let on = 0;
      if (el?.isConnected && (seen.get(el) || open > 0.001)) {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh && r.width > 0) {
          on = 1;
          hole[0] = vx(r.left + r.width / 2);
          hole[1] = vy(r.top + r.height / 2);
          hole[2] = r.width / 2 / vh;
          hole[3] = r.height / 2 / vh;
        }
      }
      const aspect = vw / vh;
      if (open > 0.001) {
        const k = open * open * (3 - 2 * open);
        if (!on) {
          // no window on this page (or not in view): the opening grows out of whatever was pressed, or the middle
          const from = night.origin;
          hole[0] = from ? vx(from.x + from.width / 2) : 0;
          hole[1] = from ? vy(from.y + from.height / 2) : 0;
          hole[2] = from ? from.width / 2 / vh : 0;
          hole[3] = from ? from.height / 2 / vh : 0;
        }
        hole[0] *= 1 - k;
        hole[1] *= 1 - k;
        hole[2] += (aspect / 2 + 0.01 - hole[2]) * k;
        hole[3] += (0.51 - hole[3]) * k;
        on = 1;
      }

      // the reading column; on screens with no real margin beside it, the whole width is kept calm.
      // Where there is a margin, the paint comes up gradually across the whole of it: no edge to see.
      const margin = (vw - 1320) / 2;
      const column = (margin < 130 ? vw : 1320 - 60) / 2 / vh;
      const feather = Math.max(0.09, (margin + 30) / vh);
      gl.uniform1f(U.u_t, clock);
      gl.uniform2f(U.u_cam, camX, camY);
      gl.uniform1f(U.u_zoom, zoom);
      // long reading (an article) and small screens (where the paint is behind everything) get a quieter sky still
      const hush = /^\/blogs\/.+/.test(route.current.path) ? 0.55 : vw <= 480 ? 0.78 : 1;
      gl.uniform1f(U.u_gain, 0.46 * (0.6 + 0.4 * hush));
      gl.uniform4f(U.u_calm, 0, column, feather, 0.021 * hush);
      gl.uniform4fv(U.u_spot, spots);
      gl.uniform4f(U.u_hole, hole[0], hole[1], hole[2], hole[3]);
      gl.uniform1f(U.u_open, on);
      gl.uniform4fv(U.u_mark, marks);
      gl.uniform1f(U.u_detail, detail);
      gl.uniform1f(U.u_halo, halo);
      gl.uniform1f(U.u_trip, trip);
      gl.uniform1f(U.u_kal, kal);
      gl.uniform4fv(U.u_wave, waves);
      // a canvas stretched far past its own pixels shows stair-steps on near-level edges: soften them there
      gl.uniform1f(U.u_soft, canvas.width / (vw * Math.min(window.devicePixelRatio || 1, 3)) < 0.56 ? 1.6 : 1);
      // the window's edge blurs while it opens and closes, and is crisp at rest
      gl.uniform1f(U.u_edge, open > 0.001 && open < 0.999 ? 0.07 * Math.sin(Math.PI * open) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      night.view.camX = camX;
      night.view.camY = camY;
      night.view.zoom = zoom;
      night.view.width = vw;
      night.view.height = vh;
      // still settling toward where it should be? then another frame is owed even when nothing animates
      return Math.abs(baseX - camX) > 0.002 || open > 0.002 || ptr.s > 0.011;
    };

    const tick = (now: number) => {
      raf = 0;
      if (document.hidden || dead || root.dataset.paper === "on") return; // nothing to draw for, or nothing shown
      const riding = !!night.ride;
      const gap = riding ? 0 : coarse ? 40 : 31;
      const dt = last ? now - last : 16;
      if (last && dt < gap - 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      // A device that cannot keep up: one coat instead of two, then fewer pixels, then no sky. It is judged from
      // the fifth frame on and a very slow frame counts three times, so a hopeless device is let go within a few
      // seconds instead of after a minute of a pegged processor.
      if (last && frames++ > 4) {
        const limit = riding ? 50 : 90;
        if (dt > limit * 3) slow += 3;
        else if (dt > limit) slow++;
        else slow = Math.max(0, slow - 1);
        if (slow > 9) {
          slow = 0;
          frames = 0;
          if (detail) detail = 0;
          else if (budget > 90_000) {
            budget /= 2.2;
            size();
          } else if (!riding) {
            // give up cleanly: no stale frame left behind, and the page goes back to how it looks without a sky
            dead = true;
            canvas.classList.remove("ready");
            setNightState("off");
            return;
          }
        }
      }
      last = now;
      const settling = frame(Math.min(dt, 100));
      if (!started) {
        started = true;
        canvas.classList.add("ready");
        setNightState("on");
      }
      const wasDirty = dirty;
      dirty = false;
      if (!still() || riding || settling || wasDirty) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      dirty = true;
      if (!raf && !dead && U.u_res) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    night.kick = wake;

    // Start only when the program is linked and the page has gone quiet.
    let poll = 0, idle = 0;
    const begin = () => {
      if (parallel && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) {
        poll = requestAnimationFrame(begin);
        return;
      }
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        if (process.env.NODE_ENV !== "production") console.warn("night sky shader:", gl.getProgramInfoLog(prog), gl.getShaderInfoLog(fs));
        setNightState("off");
        return;
      }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ["u_res", "u_t", "u_cam", "u_zoom", "u_gain", "u_ink", "u_calm", "u_spot", "u_hole", "u_open", "u_mark", "u_detail", "u_halo", "u_soft", "u_edge", "u_trip", "u_kal", "u_wave"]) U[n] = gl.getUniformLocation(prog, n);
      size();
      readInks();
      [camX, camY] = skyFor(route.current.path);
      camY -= (PARALLAX * window.scrollY) / vh;
      wake();
    };
    const w = window as Window & typeof globalThis;
    if (typeof w.requestIdleCallback === "function") idle = w.requestIdleCallback(begin, { timeout: 2500 });
    else idle = w.setTimeout(begin, 600);

    const onResize = () => {
      if (!U.u_res) return;
      size();
      wake();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!ptr.seen) {
        ptr.x = e.clientX;
        ptr.y = e.clientY;
      }
      ptr.tx = e.clientX;
      ptr.ty = e.clientY;
      ptr.seen = performance.now();
      if (!raf) wake();
    };
    // "Pause motion" and the paper reading mode change what should be drawn: wake up and look again.
    const mo = new MutationObserver(() => wake());
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-paper"] });
    const onLost = (e: Event) => {
      e.preventDefault();
      dead = true;
      canvas.classList.remove("ready");
      setNightState("off");
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", wake);
    reduce.addEventListener("change", wake);
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      dead = true;
      io.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(poll);
      if (typeof w.cancelIdleCallback === "function") w.cancelIdleCallback(idle);
      else w.clearTimeout(idle);
      mo.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", wake);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", wake);
      reduce.removeEventListener("change", wake);
      canvas.removeEventListener("webglcontextlost", onLost);
      probe.remove();
      night.kick = () => {};
      setNightState("wait");
    };
  }, []);

  return <canvas ref={ref} className="night" aria-hidden="true" />;
}
