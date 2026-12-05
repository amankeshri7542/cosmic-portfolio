"use client";

import { useEffect, useRef } from "react";

// The marbled liquid colour field: ink pools in the four palette colours, pulled apart by slow, layered noise so
// their edges curl like marbling on water. One small WebGL2 canvas, stretched over its stage.
//
// It is decoration and behaves like it:
// - the stage paints a still CSS version first (styles/acid.css `.stage`), so nothing waits on this canvas;
// - it waits for the page to go idle, and lets the shader compile off the main thread where the browser can;
// - it renders a fixed budget of pixels (far fewer than the screen has: the image is soft anyway), 60,000 on a
//   phone and 230,000 on a desktop, at 24 to 30 frames a second;
// - it stops when it scrolls away, when the tab is hidden, at the Still stop of the dial and under reduced motion,
//   where it draws exactly one frame and rests;
// - if the device cannot keep up, it lowers its resolution once, then settles on a still frame.

const VERT = `#version 300 es
in vec2 a;
out vec2 v;
void main() { v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision mediump float;
in vec2 v;
out vec4 o;
uniform vec2 u_res;
uniform float u_t;
uniform float u_amp;
uniform vec2 u_m;
uniform vec3 u_base;
uniform vec3 u_c[5];

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float amp = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += amp * noise(p); p = p * 2.03 + vec2(1.7, 9.2); amp *= 0.5; }
  return s;
}
// one pool of ink: dense at its centre, thinning to nothing at its edge
float pool(vec2 p, vec2 c, vec2 r) {
  float d = length((p - c) / r);
  return smoothstep(0.14, 0.5, 0.95 * pow(clamp(1.0 - d, 0.0, 1.0), 0.8));
}
// a ribbon of ink wandering across the field
float ribbon(vec2 p, float y, float wave, float freq, float phase, float width) {
  return smoothstep(width, 0.0, abs(p.y - (y + wave * sin(p.x * freq + phase))));
}

void main() {
  vec2 uv = vec2(v.x, 1.0 - v.y);
  vec2 p = vec2(uv.x * u_res.x / u_res.y, uv.y) * 1.55;
  float t = u_t;
  // two rounds of domain warping give the long curls; a finer third pass frays the edges
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.11)), fbm(p + vec2(5.2, 1.3) - vec2(t * 0.09, 0.0)));
  vec2 r = vec2(fbm(p + 3.2 * q + vec2(1.7, 9.2) + t * 0.07), fbm(p + 3.2 * q + vec2(8.3, 2.8) - t * 0.06));
  vec2 fine = vec2(fbm(p * 4.4 + r * 2.4 + t * 0.05), fbm(p * 4.4 - r * 2.4 + 4.0 - t * 0.04));
  vec2 w = ((r - 0.5) * 0.52 + (q - 0.5) * 0.22) * u_amp + (fine - 0.5) * 0.12;
  vec2 d = uv + w + (u_m - 0.5) * 0.05;

  vec3 col = u_base;
  col = mix(col, u_c[1], pool(d, vec2(0.18, 0.23), vec2(0.34, 0.36)) * 0.92);
  col = mix(col, u_c[2], pool(d, vec2(0.84, 0.30), vec2(0.38, 0.42)) * 0.9);
  col = mix(col, u_c[0], ribbon(d, 0.56, 0.11, 5.2, 0.4, 0.15) * 0.34);
  col = mix(col, u_c[3], pool(d, vec2(0.53, 0.12), vec2(0.31, 0.3)) * 0.9);
  col = mix(col, u_c[0], pool(d, vec2(0.34, 0.86), vec2(0.35, 0.35)) * 0.86);
  col = mix(col, u_c[1], pool(d, vec2(0.87, 0.82), vec2(0.33, 0.32)) * 0.9);
  col = mix(col, u_c[3], ribbon(d, 0.26, 0.08, 6.0, 1.0, 0.035) * 0.42);
  col = mix(col, u_c[2], ribbon(d, 0.71, 0.08, 5.5, 2.0, 0.03) * 0.4);
  col = mix(col, u_c[4], pool(d, vec2(0.62, 0.62), vec2(0.2, 0.22)) * 0.5);
  o = vec4(col, 1.0);
}`;

const INKS = ["--c1", "--c2", "--c3", "--c4", "--c5"];

function rgb(css: string): [number, number, number] {
  const m = css.match(/[\d.]+/g);
  if (!m || m.length < 3) return [0.08, 0.04, 0.09];
  // "color(srgb r g b)" is already 0..1; "rgb(r, g, b)" is 0..255
  const k = css.startsWith("color(") ? 1 : 1 / 255;
  return [Number(m[0]) * k, Number(m[1]) * k, Number(m[2]) * k];
}

export function LiquidField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return; // the CSS still under the canvas stays

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    // Where supported, the driver compiles in the background and we poll for it, so the page never waits on it.
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    gl.linkProgram(prog);

    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const mode = () => (reduce.matches || root.dataset.motion === "off" ? "still" : root.dataset.motion === "melt" ? "melt" : "flow");

    // Palette colours are read through a probe element, so any CSS colour syntax resolves to plain rgb.
    const probe = document.createElement("i");
    probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
    canvas.after(probe);
    const readInks = () => {
      const flat: number[] = [];
      for (const name of INKS) {
        probe.style.color = `var(${name}, #3fd0c4)`;
        flat.push(...rgb(getComputedStyle(probe).color));
      }
      gl.uniform3fv(uC, flat);
      probe.style.color = "var(--aubergine, #140a18)";
      gl.uniform3fv(uBase, rgb(getComputedStyle(probe).color));
    };

    const coarse = matchMedia("(pointer: coarse)").matches;
    const frameGap = coarse ? 40 : 30; // ms between frames
    let budget = coarse ? 60_000 : 230_000; // pixels drawn per frame, whatever the size of the stage
    const size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const k = Math.min(1, Math.sqrt(budget / (w * h)));
      canvas.width = Math.max(2, Math.round(w * k));
      canvas.height = Math.max(2, Math.round(h * k));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };

    let raf = 0, clock = 0, last = 0, visible = true, mx = 0.5, my = 0.5, tx = 0.5, ty = 0.5;
    let slow = 0, frames = 0, gaveUp = false, stepped = false, started = false;
    const draw = () => {
      gl.uniform1f(uT, clock);
      gl.uniform1f(uAmp, mode() === "melt" ? 1.35 : 1);
      gl.uniform2f(uM, mx, my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.classList.add("ready");
    };
    const tick = (now: number) => {
      raf = 0;
      if (!visible || document.hidden || gaveUp) return;
      const m = mode();
      if (m === "still") { draw(); return; }
      const dt = now - last;
      if (dt >= frameGap) {
        // watch for a device that cannot keep up: drop resolution once, then rest on a still frame
        if (last && frames++ > 20) {
          if (dt > 80) slow++; else slow = Math.max(0, slow - 1);
          if (slow > 10) {
            slow = 0;
            if (!stepped) { stepped = true; budget /= 2.5; size(); } else { gaveUp = true; draw(); return; }
          }
        }
        clock += (Math.min(dt, 100) / 1000) * (m === "melt" ? 0.95 : 0.36);
        last = now;
        mx += (tx - mx) * 0.04;
        my += (ty - my) * 0.04;
        draw();
      }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };

    // Start only when the program is linked and the page has gone quiet.
    let U: (n: string) => WebGLUniformLocation | null;
    let uRes: WebGLUniformLocation | null, uT: WebGLUniformLocation | null, uAmp: WebGLUniformLocation | null;
    let uM: WebGLUniformLocation | null, uBase: WebGLUniformLocation | null, uC: WebGLUniformLocation | null;
    let poll = 0, idle = 0;
    const begin = () => {
      if (parallel && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) { poll = requestAnimationFrame(begin); return; }
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return; // the CSS still stays
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      U = (n) => gl.getUniformLocation(prog, n);
      uRes = U("u_res"); uT = U("u_t"); uAmp = U("u_amp"); uM = U("u_m"); uBase = U("u_base"); uC = U("u_c");
      started = true;
      size();
      readInks();
      clock = 12; // start mid-flow, not on the first frame of the noise
      draw();
      wake();
    };
    const w = window as Window & typeof globalThis;
    if (typeof w.requestIdleCallback === "function") idle = w.requestIdleCallback(begin, { timeout: 2500 });
    else idle = w.setTimeout(begin, 600);

    const ro = new ResizeObserver(() => { if (started) { size(); draw(); } });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && started) wake(); });
    io.observe(canvas);
    // The palette cross-fades for about a second when the portrait is tapped: follow it, then settle.
    const mo = new MutationObserver(() => {
      if (!started) return;
      [0, 250, 500, 800, 1100].forEach((ms) => setTimeout(() => { readInks(); draw(); }, ms));
      wake();
    });
    mo.observe(root, { attributes: true, attributeFilter: ["data-pal", "data-motion"] });
    const onVis = () => { if (!document.hidden && started) wake(); };
    document.addEventListener("visibilitychange", onVis);
    const onReduce = () => { if (started) wake(); };
    reduce.addEventListener("change", onReduce);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = canvas.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width;
      ty = (e.clientY - r.top) / r.height;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const onLost = (e: Event) => { e.preventDefault(); gaveUp = true; canvas.classList.remove("ready"); };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(poll);
      if (typeof w.cancelIdleCallback === "function") w.cancelIdleCallback(idle); else w.clearTimeout(idle);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      reduce.removeEventListener("change", onReduce);
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onLost);
      probe.remove();
    };
  }, []);

  return <canvas ref={ref} className={className ? `liquid ${className}` : "liquid"} aria-hidden="true" />;
}
