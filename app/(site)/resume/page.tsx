import type { Metadata } from "next";
import Link from "next/link";
import { Ambient } from "@/components/acid/Ambient";
import { PageHead } from "@/components/acid/PageHead";
import { PrintButton } from "@/components/resume/PrintButton";
import { credentials, education, experience, profile, stack, SITE_URL } from "@/content/profile";
import { plates } from "@/content/work";
import { pageMetadata } from "@/lib/seo";
import { getSiteSettings } from "@/lib/studio/settings";
import styles from "./resume.module.css";

export const metadata: Metadata = pageMetadata(
  "/resume",
  "Resume — Aman Keshri (Aman Kumar), software engineer",
  "Resume of Aman Keshri (Aman Kumar), software engineer at CodeApto, Bengaluru: experience, projects, skills, certifications and education on one page.",
);

const site = SITE_URL.replace(/^https?:\/\/(www\.)?/, "");
const linkedin = profile.linkedin.replace(/^https?:\/\/(www\.)?/, "");
const github = profile.github.replace(/^https?:\/\//, "");

/** One page, built from the same data as the rest of the site, so it can never fall behind it.
 *  On screen it is a sheet of paper on the dark ground; in print it is only the sheet. */
export default async function ResumePage() {
  // An uploaded PDF (set from the private studio) becomes the one way to take the page away as a file; without
  // one, the browser's print dialog does that job. Never both side by side: they read as the same button twice.
  const { resume } = await getSiteSettings();
  const hasPdf = resume !== null;
  return (
    <div className="lab">
      <Ambient />
      <div className={`shell ${styles.page}`}>
        <PageHead
          kicker="RESUME ✺ ONE PAGE, ALWAYS CURRENT"
          title="The short *version.*"
          lede={`Everything on this sheet comes from the same data as the rest of the site. ${hasPdf ? "Download it as a PDF, or print this page." : "Save it as a PDF from your browser’s print dialog."}`}
          className={styles.head}
        >
          <p className="row">
            {hasPdf && (
              <a className="cta cta-main cta-sm" href="/resume.pdf">
                Download PDF <span aria-hidden="true">↓</span>
              </a>
            )}
            <PrintButton quiet={hasPdf} />
            <Link className="cta cta-ghost cta-sm" href="/contact">Get in touch</Link>
          </p>
        </PageHead>

        <article className={styles.sheet} aria-label="Resume of Aman Kumar Keshri">
          <header className={styles.top}>
            <h2 className={styles.name}>Aman Kumar Keshri</h2>
            <p className={styles.role}>{profile.role} · {profile.location}</p>
            <ul role="list" className={styles.contact}>
              <li><a href={`mailto:${profile.email}`}>{profile.email}</a></li>
              <li><a href={SITE_URL}>{site}</a></li>
              <li><a href={profile.linkedin}>{linkedin}</a></li>
              <li><a href={profile.github}>{github}</a></li>
            </ul>
          </header>

          <section aria-labelledby="r-profile">
            <h3 id="r-profile">Profile</h3>
            <p>
              Software engineer and AWS Certified Solutions Architect – Associate. I build products end to end: React and
              Next.js interfaces, Node.js and Rust (Axum) APIs, PostgreSQL and DynamoDB data models, and the AWS
              infrastructure they run on, with applied AI where it earns its place.
            </p>
          </section>

          <section aria-labelledby="r-exp">
            <h3 id="r-exp">Experience</h3>
            {experience.map((r) => (
              <div className={styles.item} key={r.org}>
                <div className={styles.line}>
                  <p className={styles.what}><b>{r.title}</b>, {r.org}</p>
                  <p className={styles.when}>{r.period} · {r.place}</p>
                </div>
                {r.note && <p className={styles.note}>{r.note}</p>}
                <ul>{r.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
              </div>
            ))}
          </section>

          <section aria-labelledby="r-proj">
            <h3 id="r-proj">Selected projects</h3>
            {plates.map((p) => (
              <div className={styles.item} key={p.id}>
                <div className={styles.line}>
                  <p className={styles.what}><b>{p.name}</b>, {p.system.toLowerCase()}</p>
                  <p className={styles.when}>{[p.period, p.status].filter(Boolean).join(" · ")}</p>
                </div>
                <p className={styles.stack}>{p.stack.join(", ")}</p>
                <ul>{p.notes.slice(0, 1).map((n) => <li key={n.heading}>{n.body}</li>)}</ul>
              </div>
            ))}
          </section>

          <section aria-labelledby="r-skills">
            <h3 id="r-skills">Skills</h3>
            <dl className={styles.skills}>
              {Object.entries(stack).map(([layer, items]) => (
                <div key={layer}>
                  <dt>{layer}</dt>
                  <dd>{items.join(", ")}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="r-cred">
            <h3 id="r-cred">Certifications and education</h3>
            <ul className={styles.plain}>
              {credentials.map((c) => (
                <li key={c.name} className={styles.line}>
                  <span>{c.name}</span>
                  <span className={styles.when}>{c.date}</span>
                </li>
              ))}
              <li className={styles.line}>
                <span>{education.degree}, {education.school}</span>
                <span className={styles.when}>{education.period}</span>
              </li>
            </ul>
          </section>
        </article>
      </div>
    </div>
  );
}
