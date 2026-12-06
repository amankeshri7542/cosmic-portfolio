"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

// Two ways to read the case studies. "Plain words" swaps the working models, spec sheets and notes for three short
// answers (the problem, what I built, what it guarantees). "Engineering" shows everything and is the default.
// The choice lives only in this page's state: it sets data-view on the page's own root (the nearest .lab), so
// nothing is stored, nothing leaks to other pages, and a fresh visit starts on Engineering. Without JavaScript the
// switch stays invisible (it keeps its place, so nothing below it moves when it appears) and the engineering view is what shows (Plate.module.css hides the plain answers unless
// an ancestor has data-view="plain").

const VIEWS = [
  { id: "full", label: "Engineering" },
  { id: "plain", label: "Plain words" },
] as const;
type View = (typeof VIEWS)[number]["id"];

const noop = () => () => {};

export function ViewSwitch({ className }: { className?: string }) {
  const [view, setView] = useState<View>("full");
  // false on the server and in the HTML, true once hydrated: the switch only shows when it can work.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const labelId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current?.closest<HTMLElement>(".lab");
    if (!root) return;
    if (view === "plain") root.dataset.view = "plain";
    else delete root.dataset.view;
  }, [view]);

  return (
    <div ref={ref} className={className} data-ready={ready ? "" : undefined} aria-hidden={ready ? undefined : true}>
      <span className="label" id={labelId}>Read the case studies in</span>
      <div role="group" aria-labelledby={labelId} className="seg">
        {VIEWS.map((v) => (
          <button
            type="button"
            key={v.id}
            className="tab"
            aria-pressed={view === v.id}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
    </div>
  );
}
