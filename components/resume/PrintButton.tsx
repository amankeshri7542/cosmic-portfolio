"use client";

/** Opens the browser's print dialog, where "Save as PDF" turns the sheet into a file. */
export function PrintButton() {
  return (
    <button type="button" className="cta cta-main cta-sm" onClick={() => window.print()}>
      Save as PDF <span aria-hidden="true">↓</span>
    </button>
  );
}
