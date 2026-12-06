"use client";

/**
 * Opens the browser's print dialog, where "Save as PDF" turns the sheet into a file. When the owner has
 * uploaded a PDF of his own, that download is the main action and this steps back to a plain "Print".
 */
export function PrintButton({ quiet = false }: { quiet?: boolean }) {
  return (
    <button type="button" className={quiet ? "cta cta-ghost cta-sm" : "cta cta-main cta-sm"} onClick={() => window.print()}>
      {quiet ? "Print" : <>Save as PDF <span aria-hidden="true">↓</span></>}
    </button>
  );
}
