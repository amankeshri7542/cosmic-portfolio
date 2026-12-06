import type { CSSProperties, ReactNode } from "react";
import type { Plate as PlateData } from "@/content/work";
import { caseHeads } from "@/content/services";
import { Drip, Melt, Wobble } from "@/components/acid/Text";
import styles from "./Plate.module.css";

type Vars = CSSProperties & Record<`--${string}`, string>;

/** One case study: a wobbling thesis, the working model in a coloured frame, its spec sheet and three notes.
 *  In the "plain words" view (data-view="plain" on the page root, set by ViewSwitch) the model and notes give way to three short answers. */
export function Plate({ plate, instrument, ink, tryIt }: { plate: PlateData; instrument: ReactNode; ink: 1 | 2 | 3 | 4; tryIt: string }) {
  const thesis = caseHeads[plate.id].thesis;
  return (
    <article id={plate.id} className={`sec ${styles.plate}`} data-sec="work" suppressHydrationWarning aria-labelledby={`${plate.id}-name`} style={{ "--pc": `var(--c${ink})` } as Vars}>
      <div className={styles.head}>
        <span className={styles.no} aria-hidden="true">{String(["I", "II", "III"].indexOf(plate.plate) + 1).padStart(2, "0")}</span>
        <Drip as="p" className={`kicker rb ${styles.kick}`} text={`CASE Nº ${plate.plate} ✺ ${plate.system.toUpperCase()}`} />
        <Wobble id={`${plate.id}-name`} className={`h2 ${styles.thesis}`} text={thesis} label={`${plate.name}: ${thesis.replace(/\*/g, "")}`} />
        <div className={styles.meta}>
          <span className={`stamp ${styles.name}`}>{plate.name}</span>
          <Drip className="pill" text={plate.role} />
          {plate.period && <Drip className="pill" text={plate.period} />}
          <Drip className={`pill ${styles.live}`} text={`● ${plate.status}`} />
        </div>
        <Melt className={styles.lede} text={plate.lede} />
        {plate.link && (
          <p className="row">
            <a className="cta cta-main cta-sm" href={plate.link.href} target="_blank" rel="noopener">{plate.link.label} <span aria-hidden="true">↗</span></a>
          </p>
        )}
        {plate.access && <p className={`mono ${styles.access}`}>{plate.access}</p>}
      </div>

      {/* Plain words: hidden until the switch on the page head asks for it (so without JavaScript, the engineering view). */}
      <dl className={styles.plain} aria-label={`${plate.name} in plain words`}>
        {[["The problem", plate.plain.problem], ["What I built", plate.plain.built], ["What it guarantees", plate.plain.holds]].map(([k, v], i) => (
          <div key={k} className={styles.pq}>
            <dt className="mono"><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span> {k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.lab}>
        <div className={styles.try}>
          <svg className="arrow" viewBox="0 0 70 44" width="56" height="36" aria-hidden="true">
            <path pathLength={1} d="M6 6 C 18 4, 40 8, 48 22 C 54 32, 56 36, 58 40" />
            <path pathLength={1} d="M50 34 L58 41 L64 31" />
          </svg>
          <Drip as="p" className="hint" text={tryIt} />
        </div>
        <div className={styles.frame}>{instrument}</div>
        <aside className={`jelly ${styles.spec}`} aria-label={`${plate.name} at a glance`}>
          <Drip as="p" className={`mono ${styles.specK}`} text="SPEC SHEET" />
          <dl>
            {[["System", plate.system], ["Role", plate.role], ["Period", plate.period], ["Status", plate.status]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="rline"><dt>{k.toUpperCase()}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <div className="pills">{plate.stack.map((t) => <span className="pill" key={t}>{t}</span>)}</div>
        </aside>
      </div>

      <ol className={styles.notes} role="list">
        {plate.notes.map((n, i) => (
          <li key={n.heading} className={`jelly ${styles.note}`}>
            <span className={styles.nn} aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
            <Drip as="h3" className={`disp ${styles.nh}`} text={n.heading} />
            <Melt className={styles.nb} text={n.body} />
          </li>
        ))}
      </ol>
    </article>
  );
}
