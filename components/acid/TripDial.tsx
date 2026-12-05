"use client";

import { useSyncExternalStore } from "react";
import { useRootData } from "./useRootData";

// The dial: how loud the frame is. Still stops everything, Flow is the default, Melt turns it up.
// Paragraphs, navigation and buttons are identical at all three stops; only the frame changes.
// It writes data-motion on <html> ("off" | nothing | "melt"), remembered on this device.

const STOPS = [
  { id: "off", label: "Still", hint: "No motion at all" },
  { id: "on", label: "Flow", hint: "The default: slow colour, gentle text" },
  { id: "melt", label: "Melt", hint: "Everything turned up" },
] as const;

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const mq = matchMedia(query);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

type StopId = (typeof STOPS)[number]["id"];

/** Writes the stop on <html> and remembers it. Kept outside the component: it touches the document, not React state. */
function apply(id: StopId) {
  const root = document.documentElement;
  if (id === "on") delete root.dataset.motion;
  else root.dataset.motion = id;
  try {
    localStorage.setItem("motion", id);
  } catch {}
}

export function TripDial({ className }: { className?: string }) {
  const stored = useRootData("motion");
  // A system that asks for reduced motion gets Still, and the other stops say why they are unavailable.
  const reduced = useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
  const current = reduced ? "off" : stored === "off" || stored === "melt" ? stored : "on";

  return (
    <div role="group" aria-label="Motion" className={className ? `dial ${className}` : "dial"}>
      {STOPS.map((s) => (
        <button
          type="button"
          key={s.id}
          aria-pressed={current === s.id}
          aria-disabled={reduced && s.id !== "off" ? true : undefined}
          title={reduced && s.id !== "off" ? "Your system asks for reduced motion" : s.hint}
          onClick={() => {
            if (!reduced) apply(s.id);
          }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
