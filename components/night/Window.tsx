"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { night, watchNight } from "./night";

// A framed opening in the page: through it, the painted sky at full strength (the same canvas that sits dimmed
// behind everything). Under it, a wall label and one button, which opens the window into the kite ride.
//
// The opening itself is empty. The sky's shader is told where it is (night.windowEl) and paints that rectangle
// whole. Without WebGL 2 a still of the same painting stands in, and the ride is not offered.

const Ride = dynamic(() => import("./Ride"), { ssr: false });
const subscribeNever = () => () => {};

export function NightWindow() {
  const pane = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const sky = useSyncExternalStore(watchNight, () => night.state, () => "wait" as const);
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [riding, setRiding] = useState(false);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const el = pane.current;
    night.windowEl = el;
    night.kick();
    return () => {
      if (night.windowEl === el) night.windowEl = null;
    };
  }, []);

  const readBest = useCallback(() => {
    try {
      setBest(Number(localStorage.getItem("kite-best")) || 0);
    } catch {}
  }, []);
  useEffect(() => {
    const id = requestAnimationFrame(readBest);
    return () => cancelAnimationFrame(id);
  }, [readBest]);

  const onExit = useCallback(
    (href?: string) => {
      setRiding(false);
      readBest();
      if (href) router.push(href);
    },
    [router, readBest],
  );

  return (
    <div className="nw">
      <div className="nw-frame">
        <div className="nw-pane" ref={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain lazy still: it is only ever fetched when the live sky is missing */}
          <img className="nw-still" src="/night/still.webp" alt="" width={1280} height={604} loading="lazy" decoding="async" />
        </div>
      </div>
      <div className="nw-under">
        <div className="nw-label">
          <p className="nw-t disp">Night shift</p>
          <p className="nw-m mono">Aman Keshri · 2026</p>
          <p className="nw-m mono">One fragment shader on a dark page. No image files.</p>
        </div>
        <div className="nw-go">
          {hydrated && sky !== "off" ? (
            <>
              <button type="button" className="cta cta-main" disabled={sky !== "on"} onClick={() => setRiding(true)} onPointerEnter={() => void import("./Ride")} onFocus={() => void import("./Ride")}>
                Go fly a kite <span aria-hidden="true">→</span>
              </button>
              <p className="hint">
                <span className="hover-only">Arrow keys, W A S D or drag. Esc brings you back.</span>
                <span className="touch-only">Drag anywhere to steer.</span>
                {best > 0 ? ` Your best run: ${best}.` : ""}
              </p>
            </>
          ) : (
            <p className="hint">{hydrated ? "This browser is showing a still of it. The live sky, and the kite, need WebGL 2." : "The live sky needs JavaScript and WebGL 2. This is a still of it."}</p>
          )}
        </div>
      </div>
      {riding && <Ride onExit={onExit} />}
    </div>
  );
}
