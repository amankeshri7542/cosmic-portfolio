import Link from "next/link";
import { Suspense } from "react";
import { Finder, type Destination } from "./Finder";
import { NavLinks } from "./NavLinks";
import { TripDial } from "./acid/TripDial";
import { plates, prints } from "@/content/work";
import styles from "./SiteHeader.module.css";

export const primaryNav: Destination[] = [
  { href: "/work", label: "Work", hint: "Case studies & projects" },
  { href: "/about", label: "About", hint: "Story, timeline" },
  { href: "/blogs", label: "Notes", hint: "Notes & articles" },
  { href: "/contact", label: "Contact", hint: "Say hello, start a project" },
];

const destinations: Destination[] = [
  { href: "/", label: "Home", hint: "Start" },
  ...primaryNav,
  { href: "/#services", label: "Services", hint: "What you can hire me for" },
  { href: "/#stack", label: "Tech stack", hint: "Tools I ship with" },
  { href: "/#brief", label: "Brief builder", hint: "Pick what you need" },
  ...plates.map((p) => ({ href: `/work#${p.id}`, label: p.name, hint: `Case study ${p.plate}` })),
  ...prints.map((p) => ({ href: `/work#${p.id}`, label: p.title, hint: p.kind })),
  { href: "/amankeshridotcom.pdf", label: "Resume (PDF)", hint: "Download" },
  { href: "/blogs/rss.xml", label: "RSS feed", hint: "Subscribe" },
];

export function SiteHeader() {
  return (
    <header className={`sec in vis ${styles.header}`} data-sec="head">
      <div className={styles.bar}>
        <Link href="/" className={styles.mark}>
          <svg viewBox="0 0 112 46" width="88" height="36" aria-hidden="true">
            <path d="M10 38L24 8H33L19 38H10Z" />
            <path d="M27 38L36 18L44 38H36L34 32H29L27 38Z" />
            <path d="M49 8H58V21L71 8H82L66 23L83 38H72L58 25V38H49V8Z" />
            <circle className={styles.dot} cx="94" cy="23" r="9" />
            <circle className={styles.eye} cx="94" cy="23" r="3" />
          </svg>
          <span className="sr">Aman Keshri, home</span>
        </Link>
        <Suspense
          fallback={
            <nav aria-label="Primary" className={styles.nav}>
              {primaryNav.map((d) => <Link key={d.href} href={d.href}>{d.label}</Link>)}
            </nav>
          }
        >
          <NavLinks items={primaryNav} className={styles.nav} />
        </Suspense>
        <div className={styles.tools}>
          <TripDial className={styles.dial} />
          <Finder destinations={destinations} primary={primaryNav} />
          <Link href="/contact" className={`cta cta-main ${styles.hire}`}>Get in touch</Link>
        </div>
      </div>
    </header>
  );
}
