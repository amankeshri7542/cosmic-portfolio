// Shared state between the painted sky and the things on the page that use it (the window, the kite ride).
// A plain module, read once a frame: nothing here goes through React.

/** What the kite ride asks the sky to show on one frame. Lengths are in view heights unless noted. */
export type RideFrame = {
  /** Where the view sits, in sky units. */
  cam: [number, number];
  zoom: number;
  /** How far the window has opened: 0 = as it sits on the page, 1 = the whole screen. */
  open: number;
  /** The kite, as a stone in the stream: x, y and radius in view units, and how hard it parts the paint. */
  kite: [number, number, number, number];
  /** Destination stars, four numbers each: x, y in sky units, lit 0..1, ink 0..3 (or -1 for none). */
  marks: Float32Array;
  /** How fast paint time runs (1 = real time). */
  rate: number;
  /** 0..1: colours cycle and the wind swells. */
  trip: number;
  /** 0..1: the sky folds into a kaleidoscope round the kite. */
  kal: number;
  /** Rings from caught sparks, four numbers each: x, y in sky units, age in seconds, strength (0 = none). */
  waves: Float32Array;
};

export const night = {
  /** "wait" until the sky has drawn a frame, then "on". "off" when WebGL 2 is missing or the device could not keep up. */
  state: "wait" as "wait" | "on" | "off",
  /** The view as last drawn. */
  view: { camX: 0, camY: 0, zoom: 1, width: 0, height: 0 },
  /** The framed opening on the page, if this page has one. */
  windowEl: null as HTMLElement | null,
  /** Set while the kite ride runs: called once a frame with the milliseconds since the last one. */
  ride: null as null | ((dt: number) => RideFrame),
  /** Ask for one more frame (used when nothing is animating). */
  kick: () => {},
  /** Where on the screen the ride was opened from (a button's box), when the page has no window in view. */
  origin: null as null | { x: number; y: number; width: number; height: number },
  /** Whether the kite ride is wanted. RideHost renders it; anything may ask for it with openRide(). */
  rideWanted: false,
};

const listeners = new Set<() => void>();

/** Subscribe to the sky turning on or off. */
export function watchNight(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function setNightState(state: "wait" | "on" | "off") {
  if (night.state === state) return;
  night.state = state;
  // html.sky: the sky is drawing (styles/night.css moves the page's glows under it). html.no-sky: it never will here.
  document.documentElement.classList.toggle("sky", state === "on");
  document.documentElement.classList.toggle("no-sky", state === "off");
  listeners.forEach((cb) => cb());
}

/** Sky units the view moves for one view height of page scroll: the sky is far away, so it moves slowly. */
export const PARALLAX = 0.22;

/** Each page looks at its own stretch of sky. */
export function skyFor(path: string) {
  let h = 2166136261;
  for (let i = 0; i < path.length; i++) h = Math.imul(h ^ path.charCodeAt(i), 16777619);
  const first = "/" + (path.split("/")[1] ?? "");
  const known: Record<string, [number, number]> = { "/": [2.1, 0.9], "/work": [6.4, -1.7], "/about": [-3.3, 2.6], "/blogs": [9.2, 3.4], "/contact": [-6.1, -2.2] };
  return known[first] ?? [((h >>> 0) % 2000) / 100 - 10, (((h >>> 8) >>> 0) % 1200) / 100 - 6];
}

const rideListeners = new Set<() => void>();
export function watchRide(cb: () => void) {
  rideListeners.add(cb);
  return () => {
    rideListeners.delete(cb);
  };
}
/** Open the kite ride. Pass the element it was opened from: the window grows out of it and focus returns to it. */
export function openRide(from?: Element | null) {
  if (night.state !== "on" || night.rideWanted) return;
  const r = from?.getBoundingClientRect();
  night.origin = r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
  night.rideWanted = true;
  rideListeners.forEach((cb) => cb());
}
export function closeRide() {
  if (!night.rideWanted) return;
  night.rideWanted = false;
  rideListeners.forEach((cb) => cb());
}
