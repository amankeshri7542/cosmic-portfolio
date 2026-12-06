/// <reference types="react/experimental" />
import { ViewTransition, type ReactNode } from "react";

/** A template is created afresh for each route, so the page inside it gets an enter and an exit.
 *  The old page lets go and the new one rises in like a tide (styles/frame.css, "page transitions").
 *  Browsers without the View Transitions API, the Still stop of the dial and reduced motion all get a plain swap. */
export default function SiteTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
