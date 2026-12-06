// The night sky is one painting, made fresh every frame by this fragment shader. No images.
//
// How the paint is laid:
// - A slow wind blows left to right, with swells. Brush dabs are set in rows that follow it and slide along it.
// - Stars are stones in that stream: the rows part round them. Each wears rings of dabs wheeling round a core.
// - Whorls are spirals of pale dabs; the stream leans into them and passes round.
// - The page can drop its own stones in (the portrait, the cursor, the kite) and the paint flows round those too.
// - Two coats over an underpainting, each dab with bristle streaks, a dry tail and a lit upper edge.
//
// Everything is placed by hashing a grid, so the sky is endless and the same every visit.

export const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

export const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res;     // canvas size in pixels
uniform float u_t;      // paint time, seconds
uniform vec2 u_cam;     // where the view sits in the sky
uniform float u_zoom;   // sky units per view height
uniform float u_gain;   // strength of the paint on the page, 0..1
uniform vec3 u_ink[4];  // the four palette inks
uniform vec4 u_calm;    // reading column: centre x, half width, softness, ceiling for the paint's light there
uniform vec4 u_spot[3]; // stones the page puts in the stream: x, y, radius (view units), strength
uniform vec4 u_hole;    // the window: centre x, y and half size, in view units. Inside it the paint is at full strength
uniform float u_open;   // 0 = no window, 1 = window open
uniform vec4 u_mark[6]; // the kite ride's destination stars: x, y (sky units), lit 0..1, ink (-1 = none)
uniform float u_detail; // 1 = two coats of strokes, 0 = one
uniform float u_halo;   // 0..1: paint rings round the portrait, carrying its own neon rings on outward
uniform float u_soft;   // how soft a dab's edge is, in pixels: more when the canvas is stretched far (phones)
uniform float u_edge;   // how soft the window's edge is, in view units: it blurs while the window opens
uniform float u_trip;   // the kite ride only, 0..1: colours cycle, the wind swells
uniform float u_kal;    // the kite ride only, 0..1: the sky folds into a six-way kaleidoscope round the kite
uniform vec4 u_wave[3]; // rings spreading through the paint from caught sparks: x, y (sky units), age in seconds, strength

const float TAU = 6.2831853;
const float WR = 0.0180;   // row width of the broad brush
const float WS = 0.0128;   // ring width of the finer brush the stars are painted with

float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 17.17)); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// turn a colour round the wheel by a radians
vec3 hue(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a), sa = sin(a); return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca); }
// 1 at and below lo, 0 at and above hi. (smoothstep with its edges reversed is undefined by the spec.)
float fade(float hi, float lo, float x) { return 1.0 - smoothstep(lo, hi, x); }

// One dab of a loaded brush. a: across (-0.5..0.5), b: along (0..1), asp: its length in widths.
// Returns x = how much paint, y = light caught by the ridge of the paint.
vec2 dab(float a, float b, float asp, float id, float id2, float br, float e) {
  float hw = 0.39 + 0.09 * id2;
  float x = (b - 0.5) * asp;
  float y = a + (id - 0.5) * 0.12 + 0.05 * sin(b * 3.14159) * (id2 - 0.5) * 2.0;   // a little off line, a little bowed
  float reach = asp * 0.5 - hw - 0.04 - 0.34 * id;                                  // uneven gaps between dabs
  float d = length(vec2(max(abs(x) - reach, 0.0), y)) - hw;
  float m = fade(e, -e, d);
  float lift = smoothstep(0.52, 1.0, b);                                            // the far end drags out dry
  m *= smoothstep(0.0, 0.35, (1.0 - lift * 1.15) + (br - 0.62) * 1.5 * lift);
  float ridge = smoothstep(0.02, 0.30, y) * 0.5 - fade(-0.04, -0.32, y) * 0.34;
  return vec2(m, ridge);
}

// Paint value to colour: deep paint, then the ink, then paler paint where it lies thickest.
vec3 paint(vec3 ink, float lum) {
  vec3 deep = ink * 0.07 + vec3(0.012, 0.012, 0.05);
  vec3 pale = mix(ink, vec3(1.0, 0.97, 0.88), 0.6);
  lum = clamp(lum, 0.0, 1.3);
  return lum < 0.7 ? mix(deep, ink, pow(lum / 0.7, 1.35)) : mix(ink, pale, (lum - 0.7) / 0.6);
}

// One coat of sky: rows that follow the stream (F.y), cut into dabs that slide along it (F.x).
vec4 coat(vec2 F, float W, float L, float t, float seed, float lift, vec3 ink0, float tone, float px, float dim) {
  float rowf = F.y / W;
  float row = floor(rowf);
  float r1 = h11(row + seed), r2 = h11(row * 1.7 + seed + 3.1);
  float len = L * mix(0.72, 1.5, r1);
  float s = F.x / len + r2 * 61.0 - t * mix(0.028, 0.080, r2) / len;
  float cell = floor(s);
  float id = h21(vec2(cell + 0.5, row * 0.731 + seed * 9.0));
  float id2 = h21(vec2(cell + 4.7, row * 0.37 + seed));
  float br = vnoise(vec2(s * 1.4 + id * 13.0, rowf * 9.0 + id2 * 5.0));
  vec2 d = dab(fract(rowf) - 0.5, fract(s), len / W, id, id2, br, px / W * 1.3 + 0.012);
  vec3 ink = ink0;
  if (id2 > 0.95) {                                                 // the odd stray dab of another colour
    int j = int(floor(id * 3.999));
    ink = (dim > 0.5 && (j == 0 || j == 3)) ? u_ink[1] : u_ink[j];  // dimmed lime and orange turn to mud: keep to the cool inks there
  }
  float lum = tone + 0.22 * (id - 0.5) + 0.13 * (br - 0.5) + 0.17 * d.y + lift;
  return vec4(paint(ink, lum), d.x);
}

// A star at offset d: rings of dabs wheeling round a core of thick paint. Returns colour and cover.
vec4 star(vec2 d, float r, float rings, float coreR, vec3 sink, float seed, float spin, float pulse, float t, float px) {
  float kf = (r - coreR) / WS;
  float rag = (vnoise(d * 170.0) - 0.5) * 0.5;
  float coreM = fade(0.12 + rag, -0.20 + rag, kf);
  float k = max(floor(kf), 0.0);
  float rmid = coreR + (k + 0.5) * WS;
  float n = max(5.0, floor(TAU * rmid / (WS * mix(2.6, 4.2, h11(k + seed * 7.0)))));
  float s = atan(d.y, d.x) / TAU * n + spin * t * (rings + 2.0) / (1.0 + k) + h11(k * 3.1 + seed * 5.0) * 7.0;
  float cellr = mod(floor(s), n);
  float id = h21(vec2(cellr + seed * 31.0, k + 0.5));
  float id2 = h21(vec2(cellr + 9.1, k + seed * 3.0));
  float br = vnoise(vec2(s * 1.4 + id * 13.0, kf * 9.0));
  vec2 db = dab(fract(kf) - 0.5, fract(s), TAU * rmid / n / WS, id, id2, br, px / WS * 1.2 + 0.012);
  float fall = (k + 0.5) / rings;                                       // 0 at the core, 1 at the rim
  float lum = mix(1.16, 0.46, pow(fall, 0.9)) + 0.34 * (id - 0.5) + 0.14 * (br - 0.5) + 0.20 * db.y;
  vec3 ringInk = id2 > 0.86 ? mix(sink, u_ink[2], 0.6) : sink;          // the odd cool dab among the warm
  vec3 ring = paint(ringInk, lum * pulse);
  float ringM = db.x * step(0.0, kf) * step(kf, rings) * (1.0 - 0.55 * smoothstep(0.55, 1.0, fall) * step(0.45, id));
  vec3 corePaint = paint(sink, (1.20 + 0.10 * (vnoise(d * 70.0) - 0.5) + 0.14 * smoothstep(-coreR, coreR, d.y)) * pulse);
  return vec4(mix(ring, corePaint, coreM), max(ringM, coreM));
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;   // the view, one unit tall
  float t = u_t;
  // the kaleidoscope: the view is folded into six mirrored wedges that turn slowly about the middle
  vec2 pk = p;
  if (u_kal > 0.0) {
    float seg = TAU / 6.0;
    float af = abs(mod(atan(p.y, p.x) + t * 0.07, seg) - seg * 0.5);
    pk = mix(p, length(p) * vec2(cos(af), sin(af)), u_kal);
  }
  vec2 w = pk * u_zoom + u_cam;                         // the same point in the sky
  float px = u_zoom / u_res.y * u_soft;                 // the softness of an edge, in sky units
  float pv = px / u_zoom;                               // the same, in view units

  // Where on the page is this? Through the window the paint is whole. Behind the reading column it is held
  // down; beside the column, and round the portrait, it is let up.
  vec2 hd = abs(p - u_hole.xy) - u_hole.zw;
  float inside = u_open * (1.0 - smoothstep(-u_edge, u_edge + pv * 1.5, max(hd.x, hd.y)));
  float outside = smoothstep(u_calm.y, u_calm.y + u_calm.z, abs(p.x - u_calm.x));
  vec2 pd = p - u_spot[0].xy;
  float lit = u_spot[0].w > 0.0 ? fade(1.5, 1.0, length(pd) / max(u_spot[0].z, 0.001)) : 0.0;
  float dim = 1.0 - max(inside, outside);               // 1 where the paint is held down

  // weather: which ink a region leans to
  float region = vnoise(w * 0.42 + vec2(3.0, 0.0));
  float region2 = vnoise(w * 0.27 + vec2(9.0, 2.0));
  vec3 ink = u_ink[2];                                               // periwinkle carries the sky
  ink = mix(ink, u_ink[1], smoothstep(0.64, 0.88, region) * 0.78);   // pink weather
  ink = mix(ink, u_ink[0], smoothstep(0.72, 0.90, region2) * 0.50 * (1.0 - dim));  // a lime front, rarer (never where dimmed: dark lime is olive)

  float sA = 0.0; vec3 sC = vec3(0.0); vec3 glow = vec3(0.0);
  vec2 push = vec2(0.0);                                 // how far the stones shoulder the stream aside

  // whorls: spirals of pale dabs. The stream leans into them and passes round.
  const float GW = 1.30;
  vec2 wc = floor(w / GW - 0.5);
  vec2 q = w;
  float turn = 0.0;
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec2 c = wc + vec2(float(i), float(j));
    float pick = h21(c * 1.91 + 6.3);
    if (pick < 0.30) continue;
    vec2 rnd = h22(c + 3.5);
    float rings = 9.0 + floor(h21(c * 0.37 + 1.1) * 5.999);          // 9..14 turns wide
    float R = (rings + 1.2) * WR;
    vec2 ctr = (c + 0.5 + 0.36 * (rnd - 0.5)) * GW;
    vec2 d = w - ctr;
    float r2 = dot(d, d), r = sqrt(r2);
    float sgn = pick > 0.65 ? 1.0 : -1.0;
    float Rw = min(2.3 * R, GW * 0.5);
    float x = r2 / (Rw * Rw);
    if (x < 1.0) {                                                   // the stream is wound a little round the wheel
      float th = sgn * 1.15 * (1.0 - x) * (1.0 - x);
      q = ctr + rot(th) * (q - ctr);
      turn += th;
    }
    float win = fade(min(3.4 * R, GW * 0.5), 1.4 * R, r);
    vec2 dd = rot(turn) * d;
    push += 0.58 * R * R * vec2(dd.x, -dd.y) / max(r2, 0.34 * R * R) * win;
    if (r < R * 1.12) {
      // three or four arms of dabs wind out from the middle; each dab keeps its length the whole way
      float arms = 3.0 + floor(rnd.y * 1.999);
      float pa = sgn * atan(d.y, d.x);
      float u = r / WR - arms * pa / TAU;
      float fu = floor(u);
      float arm = mod(fu, arms);
      float Th = pa + TAU * (fu - arm) / arms;                       // the angle, unwound along this arm
      float arc = WR * ((arm + 0.5) * Th + arms * Th * Th / (2.0 * TAU));
      float len = WR * mix(3.6, 5.0, h11(arm + pick * 7.0));
      float s = arc / len - t * mix(0.030, 0.055, h11(arm * 3.1 + pick)) / len + h11(arm * 5.7 + pick * 3.0) * 9.0;
      float cellr = floor(s);
      float id = h21(vec2(cellr * 0.731 + pick * 31.0, arm + 0.5));
      float id2 = h21(vec2(cellr * 0.37 + 9.1, arm + pick * 3.0));
      float br = vnoise(vec2(s * 1.4 + id * 13.0, u * 9.0));
      vec2 db = dab(fract(u) - 0.5, fract(s), len / WR, id, id2, br, px / WR * 1.2 + 0.012);
      float fall = clamp(r / R, 0.0, 1.0);
      float lum = mix(1.08, 0.30, pow(fall, 0.9)) + 0.30 * (id - 0.5) + 0.12 * (br - 0.5) + 0.18 * db.y;
      vec3 wk = mix(ink, u_ink[2], 0.5);
      if (id2 > 0.93 && dim < 0.5) wk = u_ink[int(floor(id * 3.999))];
      float rag = (vnoise(d * 150.0) - 0.5) * 0.5;
      float coreM = fade(1.25 + rag, 0.95 + rag, r / WR);
      float m = max(db.x * fade(1.02, 0.80 - 0.22 * id, fall), coreM);
      if (m > sA) { sA = m; sC = mix(paint(wk, lum), paint(wk, 1.16 + 0.12 * (vnoise(d * 70.0) - 0.5)), coreM); }
      glow += wk * 0.12 * exp(-r2 / (R * R) * 3.0);
    }
  }

  // the wind: a level stream with slow swells (and heavier ones when the ride gets strange)
  float swell = 1.0 + 1.7 * u_trip;
  vec2 z = q + swell * vec2(
    0.050 * sin(q.y * 2.3 + t * 0.050) + 0.022 * sin(q.y * 5.1 - q.x * 1.3 + t * 0.041),
    0.090 * sin(q.x * 1.9 + t * 0.043) + 0.040 * sin(q.x * 4.1 + q.y * 2.4 - t * 0.036) + 0.018 * sin(q.x * 9.0 - t * 0.06));
  mat2 tw = rot(turn);

  // stars, on a loose grid
  const float G = 0.46;
  vec2 gc = floor(w / G);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = gc + vec2(float(i), float(j));
    float pick = h21(c * 1.37 + 2.2);
    if (pick < 0.52) continue;
    vec2 rnd = h22(c + 0.5);
    float sz = h21(c * 0.71 + 8.8);
    float rings = 2.0 + floor(sz * sz * 5.999);            // 2..7 rings, small stars commoner
    float coreR = WS * (1.0 + 0.22 * rings);
    float R = coreR + rings * WS;
    vec2 d = w - (c + 0.25 + 0.5 * rnd) * G;
    float r2 = dot(d, d), r = sqrt(r2);
    float win = fade(min(4.2 * R, G), 1.5 * R, r);
    if (win <= 0.0) continue;
    vec2 dd = tw * d;
    push += 0.60 * R * R * vec2(dd.x, -dd.y) / max(r2, 0.34 * R * R) * win;
    float hue = h21(c * 3.3 + 4.1);
    vec3 sink = hue < 0.42 ? u_ink[0] : (hue < 0.72 ? u_ink[3] : u_ink[1]);     // lime, orange or pink
    sink = mix(sink, hue < 0.42 ? u_ink[2] : u_ink[1], 0.88 * dim);             // dimmed, the warm inks go to mud: cool them
    float pulse = 0.90 + 0.10 * sin(t * mix(0.35, 0.9, rnd.y) + pick * 40.0);
    float rr = r / R;
    glow += sink * 0.26 * exp(-rr * rr * 1.1) * pulse;
    if (rr < 1.15) {
      float spin = (h11(pick * 91.0) > 0.5 ? 1.0 : -1.0) * mix(0.05, 0.10, rnd.x);
      vec4 st = star(d, r, rings, coreR, sink, pick, spin, pulse, t, px);
      if (st.a > 0.01) { sC = mix(sC, st.rgb, st.a); sA = max(sA, st.a); }
    }
  }

  // the kite ride's destination stars: larger than any other and ringed with a pale dashed rim, so a page is
  // never mistaken for scenery. Brighter once reached.
  for (int i = 0; i < 6; i++) {
    vec4 mk = u_mark[i];
    if (mk.w < 0.0) continue;
    const float rings = 10.0;
    float coreR = WS * 3.4;
    float R = coreR + rings * WS;
    vec2 d = w - mk.xy;
    float r2 = dot(d, d), r = sqrt(r2);
    float win = fade(3.6 * R, 1.5 * R, r);
    if (win <= 0.0) continue;
    vec2 dd = tw * d;
    push += 0.60 * R * R * vec2(dd.x, -dd.y) / max(r2, 0.34 * R * R) * win;
    vec3 sink = u_ink[int(mk.w)];
    float pulse = 0.92 + 0.08 * sin(t * 1.1 + float(i) * 2.0) + 0.16 * mk.z;
    float rr = r / R;
    glow += sink * (0.30 + 0.25 * mk.z) * exp(-rr * rr * 0.9) * pulse;
    if (rr < 1.3) {
      vec4 st = star(d, r, rings, coreR, sink, 0.37 + float(i) * 0.11, (mod(float(i), 2.0) < 0.5 ? 0.07 : -0.07), pulse, t, px);
      if (st.a > 0.01) { sC = mix(sC, st.rgb, st.a); sA = max(sA, st.a); }
      float rim = abs(r - (R + 1.5 * WS)) / WS;
      float dash = step(fract(atan(d.y, d.x) / TAU * 30.0 + t * 0.04), 0.58);
      float rimA = fade(0.34, 0.20, rim) * dash * (0.72 + 0.28 * mk.z);
      if (rimA > 0.01) { sC = mix(sC, vec3(1.0, 0.97, 0.88), rimA); sA = max(sA, rimA); }
    }
  }

  // stones placed by the page: the portrait, the cursor, the kite
  for (int i = 0; i < 3; i++) {
    vec4 sp = u_spot[i];
    if (sp.w <= 0.0) continue;
    vec2 d = (p - sp.xy) * u_zoom;
    float R = max(sp.z * u_zoom, 0.0001);
    float r2 = dot(d, d);
    float win = fade(4.2 * R, 1.4 * R, sqrt(r2));
    vec2 dd = tw * d;
    push += sp.w * R * R * vec2(dd.x, -dd.y) / max(r2, 0.34 * R * R) * win;
  }
  // a caught spark sends a ring out through the wet paint
  float ringLight = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wv = u_wave[i];
    if (wv.w <= 0.0) continue;
    vec2 d = w - wv.xy;
    float r = length(d) + 0.0001;
    float front = r - wv.z * 0.62;
    float amp = wv.w * exp(-wv.z * 1.5) * exp(-front * front / 0.0035);
    push += (d / r) * amp * 0.045;
    ringLight += amp;
  }
  vec2 F = z + push;

  // currents: ribbons of lighter and darker paint running with the stream
  float band = vnoise(vec2(F.x * 0.50, F.y * 5.0));
  float band2 = vnoise(vec2(F.x * 0.21 - 3.0, F.y * 1.6 + 5.0));
  float tone = 0.34 + 0.44 * (band - 0.5) + 0.56 * (band2 - 0.47) + 0.10 * inside;

  // an underpainting, then two coats: broad strokes, and finer ones on top with some rows left bare
  vec3 col = paint(ink, tone * 0.45 - 0.02);
  float cov = 0.72;
  vec4 c1 = coat(F, 0.0190, 0.078, t, 1.0, -0.04, ink, tone, px, dim);
  col = mix(col, c1.rgb, c1.a);
  cov = max(cov, c1.a);
  if (u_detail > 0.5) {
    vec2 F2 = F + vec2(0.137, 0.0061);
    vec4 c2 = coat(F2, 0.0128, 0.058, t * 1.2, 7.0, 0.08, ink, tone, px, dim);
    float a2 = c2.a * step(0.42, h21(vec2(floor(F2.y / 0.0128), 3.0)));
    col = mix(col, c2.rgb, a2);
    cov = max(cov, a2);
  }
  col += glow * (0.30 + 0.70 * cov);
  col *= 1.0 + 0.9 * ringLight;
  col = mix(col, sC, sA);
  cov = max(cov, sA);
  // the trip: every colour slides round the wheel, in bands that travel across the sky
  if (u_trip > 0.0) {
    // The swing stops short of the far side of the wheel: turned all the way round, the dark blues of the sky
    // become dark yellows, which read as mud. This way it runs teal, blue, violet, pink and back.
    float ph = t * 0.9 + w.x * 1.1 + w.y * 0.7 + 2.5 * tone;
    col = mix(col, max(hue(col, 1.55 * sin(ph)), 0.0) * (1.0 + 0.18 * u_trip), u_trip);
  }

  // On the page the paint is thinned and its light is held under a ceiling behind the reading column: highlights
  // flatten, the dark blues stay as they are. The canvas is laid over the page's glows with "lighten", so paint
  // only ever shows where it is brighter than what is already there: it cannot wash out a glow or the text on it.
  vec3 c = col * u_gain;
  float Y = dot(c * c, vec3(0.2126, 0.7152, 0.0722));    // its light, near enough
  float top = mix(u_calm.w, 0.22, max(outside, lit * 0.8));
  c *= sqrt(1.0 / sqrt(sqrt(1.0 + pow(Y / top, 4.0))));  // a smooth ceiling at top
  // The portrait is this painting's moon: its neon rings carry on outward as rings of dabs. They thin toward
  // the rim and leave the space under the portrait clear, where its caption sits.
  if (u_halo > 0.0) {
    float R0 = u_spot[0].z, r = length(pd);
    float Wp = 0.105 * R0;
    float kf = (r - 1.44 * R0) / Wp;
    if (kf > 0.0 && kf < 4.0) {
      float k = floor(kf);
      float rmid = 1.44 * R0 + (k + 0.5) * Wp;
      float n = floor(TAU * rmid / (Wp * mix(3.2, 4.6, h11(k + 2.7))));
      float s = atan(pd.y, pd.x) / TAU * n + (mod(k, 2.0) < 0.5 ? 0.012 : -0.016) * t * (7.0 - k) + h11(k * 3.1) * 7.0;
      float cellr = mod(floor(s), n);
      float id = h21(vec2(cellr + 3.0, k + 0.5)), id2 = h21(vec2(cellr + 9.1, k + 1.3));
      float br = vnoise(vec2(s * 1.4 + id * 13.0, kf * 9.0));
      vec2 db = dab(fract(kf) - 0.5, fract(s), TAU * rmid / n / Wp, id, id2, br, pv / Wp * 1.2 + 0.012);
      float fall = kf / 4.0;
      float below = smoothstep(0.50, 0.86, -pd.y / max(r, 0.0001));
      float m = db.x * (1.0 - fall * fall) * (1.0 - below) * u_halo * (1.0 - 0.6 * step(0.5, id) * fall);
      vec3 rk = u_ink[int(mod(k, 3.0))];
      vec3 ring = paint(rk, mix(0.84, 0.36, fall) + 0.30 * (id - 0.5) + 0.12 * (br - 0.5) + 0.18 * db.y) * 0.74;
      c = mix(c, ring, m);
    }
  }
  c = mix(c, col, inside);
  float grain = (h21(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) * (2.0 / 255.0);
  o = vec4(c + grain, 1.0);
}`;
