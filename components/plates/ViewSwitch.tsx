"use client";

import { useState } from "react";

// Two ways to read the case studies. "Plain words" keeps the problem, what was built and what it guarantees,
// and folds away the simulators, spec sheets and diagrams. "Engineering" shows everything (the default).
// It sets data-view on <html>; styles/frame.css hides `.eng` blocks in the plain view.

const VIEWS = [
  { id: "full", label: "Engineering" },
  { id: "plain", label: "Plain words" },
] as const;

function apply(id: (typeof VIEWS)[number]["id"]) {
  if (id === "plain") document.documentElement.dataset.view = "plain";
  else delete document.documentElement.dataset.view;
}

export function ViewSwitch() {
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("full");
  return (
    <div role="group" aria-label="How to read this page" className="dial big">
      {VIEWS.map((v) => (
        <button
          type="button"
          key={v.id}
          aria-pressed={view === v.id}
          onClick={() => {
            setView(v.id);
            apply(v.id);
          }}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
