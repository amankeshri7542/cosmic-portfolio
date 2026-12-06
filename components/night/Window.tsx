"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { night, openRide, watchNight, watchRide } from "./night";
import { loadRide } from "./RideHost";
import { track } from "../Beacon";

// A framed opening in the page: through it, the painted sky at full strength (the same canvas that sits dimmed
// behind everything). Under it, a wall label and one button, which opens the window into the kite ride.
//
// The opening itself is empty. The sky's shader is told where it is (night.windowEl) and paints that rectangle
// whole. Without WebGL 2 a still of the same painting stands in, and the ride is not offered.

const subscribeNever = () => () => {};

export function NightWindow() {
  const pane = useRef<HTMLDivElement>(null);
  const sky = useSyncExternalStore(watchNight, () => night.state, () => "wait" as const);
  const riding = useSyncExternalStore(watchRide, () => night.rideWanted, () => false);
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const el = pane.current;
    night.windowEl = el;
    night.kick();
    return () => {
      if (night.windowEl === el) night.windowEl = null;
    };
  }, []);

  // the best run is read when the page wakes, and again whenever a ride ends
  const readBest = useCallback(() => {
    try {
      setBest(Number(localStorage.getItem("kite-best")) || 0);
    } catch {}
  }, []);
  useEffect(() => {
    if (riding) return;
    const id = requestAnimationFrame(readBest);
    return () => cancelAnimationFrame(id);
  }, [riding, readBest]);

  return (
    <div className="nw">
      <div className="nw-frame">
        <div className="nw-pane" ref={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain lazy still, hidden as soon as the live sky is on, so it is rarely fetched at all */}
          <img className="nw-still" src="/night/still.webp" alt="" width={1280} height={604} loading="lazy" decoding="async" />
        </div>
      </div>
      <div className="nw-under">
        <div className="nw-label">
          <p className="nw-t disp">Night shift</p>
          <p className="nw-m mono">Aman Keshri · 2026</p>
          <p className="nw-m mono">GLSL on a dark page</p>
        </div>
        <div className="nw-go">
          {hydrated && sky !== "off" ? (
            <>
              <button type="button" className="cta cta-main" aria-disabled={sky !== "on"} onClick={(e) => {
                  if (night.state !== "on") return;
                  track("kite_open");
                  openRide(e.currentTarget);
                }} onPointerEnter={() => void loadRide()} onFocus={() => void loadRide()}>
                Go fly a kite <span aria-hidden="true">→</span>
              </button>
              <p className="hint">
                <span className="hover-only">Arrows, W A S D or drag. Esc to land.</span>
                <span className="touch-only">Drag anywhere to steer.</span>
                {best > 0 ? ` Your best run: ${best}.` : ""}
              </p>
            </>
          ) : (
            <p className="hint">{hydrated ? "This browser is showing a still of it. The live sky, and the kite, need WebGL 2." : "The live sky needs JavaScript and WebGL 2. This is a still of it."}</p>
          )}
        </div>
      </div>
    </div>
  );
}
