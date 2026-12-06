import { ViewTransition, type ReactNode } from "react";

/** A template is created afresh for each route, so the page inside it gets an enter and an exit.
 *  The old page lets go and the new one rises in (styles/extras.css, "page transitions").
 *  Browsers without the View Transitions API, "Pause motion" and reduced motion all get a plain swap. */
export default function SiteTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
