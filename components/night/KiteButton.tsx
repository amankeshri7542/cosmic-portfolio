"use client";

import { useSyncExternalStore } from "react";
import { night, openRide, watchNight } from "./night";
import { loadRide } from "./RideHost";
import { track } from "../Beacon";

// The way into the kite ride from anywhere: a small button in the header. Its place is kept from the first paint
// (so the header never rearranges itself) and it fades in when the sky is running; night.css keeps it hidden until
// then, which also covers a page without JavaScript. On a device that has no sky it steps away entirely.

export function KiteButton({ className }: { className?: string }) {
  const sky = useSyncExternalStore(watchNight, () => night.state, () => "wait" as const);
  if (sky === "off") return null;
  return (
    <button
      type="button"
      className={className ? `kite-b ${className}` : "kite-b"}
      aria-disabled={sky !== "on"}
      aria-label="Fly a kite through the night sky"
      title="Fly a kite"
      onClick={(e) => {
        if (night.state !== "on") return;
        track("kite_open");
        openRide(e.currentTarget);
      }}
      onPointerEnter={() => void loadRide()}
      onFocus={() => void loadRide()}
    >
      <svg viewBox="0 0 34 34" width="26" height="26" aria-hidden="true">
        <g transform="rotate(-32 17 15)">
          <path d="M17 3 27 15 17 17Z" fill="var(--c1)" />
          <path d="M17 3 7 15 17 17Z" fill="var(--c3)" />
          <path d="M27 15 17 27 17 17Z" fill="var(--c2)" />
          <path d="M7 15 17 27 17 17Z" fill="var(--c4)" />
          <path d="M17 3 27 15 17 27 7 15Z M17 3V27 M7 15H27" fill="none" stroke="#0A0A0F" strokeWidth="2" strokeLinejoin="round" />
        </g>
        <path className="kite-s" d="M13 26c-2 2-1 4-4 5" fill="none" stroke="var(--paper)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="kite-l">Fly a kite</span>
    </button>
  );
}
