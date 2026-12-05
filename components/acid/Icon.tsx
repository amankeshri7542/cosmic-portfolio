import { icons, type IconName } from "./icons";

/** A brand mark from the icon set, drawn in the current text colour. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d={icons[name]} />
    </svg>
  );
}
