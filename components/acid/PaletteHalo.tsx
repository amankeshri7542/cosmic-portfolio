"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRootData } from "./useRootData";

/** The portrait is a button: each tap turns the five inks of the whole site one place round, and the mandala
 *  throws its petals outward for a moment. The choice is remembered on this device. */
export function PaletteHalo({ children }: { children: ReactNode }) {
  const pal = Number(useRootData("pal")) || 0;
  const [burst, setBurst] = useState(false);
  const timer = useRef(0);

  function shift() {
    const next = (pal + 1) % 4;
    if (next) document.documentElement.dataset.pal = String(next);
    else delete document.documentElement.dataset.pal;
    try {
      localStorage.setItem("pal", String(next));
    } catch {}
    setBurst(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(false), 900);
  }

  return (
    <div className="halo-wrap">
      <button type="button" className={burst ? "halo burst" : "halo"} onClick={shift}>
        {children}
        <span className="sr">: Shift the colours of the page ({pal + 1} of 4)</span>
      </button>
      <p className="hint halo-hint">Tap my face to shift the colours ({pal + 1}/4)</p>
    </div>
  );
}
