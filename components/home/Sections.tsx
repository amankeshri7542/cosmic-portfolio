import Link from "next/link";
import { Drip, Melt, Wobble } from "@/components/acid/Text";
import { experience, credentials, education, profile } from "@/content/profile";
import { caseHeads, fresh, habits, homeFaq, processSteps, services, terms } from "@/content/services";
import { plates } from "@/content/work";
import { getPublishedPosts } from "@/lib/posts";
import { formatDate } from "@/lib/post-types";
import { homeArt, sysArt, type Figure } from "./art";

/** A numbered section head: outlined number, kicker pill and a wobbling heading.
 *  Leave `n` out and the page counts its own sections, so the numbers can never drift from the order. */
export function Head({ n = "auto", kicker, title, id, flip, size, hint }: { n?: string; kicker: string; title: string | string[]; id: string; flip?: boolean; size?: "xl" | "sm"; hint?: string }) {
  return (
    <div className={flip ? "hd flip" : "hd"} data-n={n}>
      <Drip as="p" className="kicker" text={kicker} />
      <Wobble id={id} className={size ? `h2 ${size}` : "h2"} text={title} />
      {hint && <Drip as="p" className="hint" text={hint} />}
    </div>
  );
}

export function Blueprint({ fig, caption, tag, label, wide }: { fig: Figure; caption: string; tag: string; label: string; wide?: boolean }) {
  return (
    <figure className={wide ? "bp wide" : "bp"} aria-label={label}>
      <figcaption>{caption} <span>{tag}</span></figcaption>
      <svg className="sd" viewBox={fig.viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: fig.svg }} />
      {fig.code && <pre className="code" aria-hidden="true" dangerouslySetInnerHTML={{ __html: fig.code }} />}
    </figure>
  );
}

/** The three case studies, all on screen at once: the first across the full width, two beneath it. */
export function Cases() {
  const inks = [1, 3, 5];
  return (
    <div className="cases">
      {plates.map((p, i) => (
        <article className={i === 0 ? "case2 wide" : "case2"} key={p.id} style={{ background: `var(--c${inks[i]})` }}>
          <div className="col">
            <div className="tags">
              <span className="stamp">{p.status.toUpperCase()}</span>
              {p.period && <span className="tag">{p.period.toUpperCase()}</span>}
              <span className="tag">{i + 1} / {plates.length}</span>
            </div>
            <Wobble as="h3" className="disp case-t" text={caseHeads[p.id].thesis} />
            <Drip as="p" className="mono case-n" text={`${p.name} · ${p.role}`} />
            {i > 0 && <Melt className="case-l" text={p.lede} />}
            <div className="tags">{p.stack.map((s) => <span className="tag soft" key={s}>{s}</span>)}</div>
            <Link href={`/work#${p.id}`} className="cta cta-dark cta-sm">Read the case study <span aria-hidden="true">→</span></Link>
          </div>
          {i === 0 && (
            <div className="col">
              <Melt className="case-l" text={p.lede} />
              {p.notes.slice(0, 2).map((note) => (
                <div className="case-note" key={note.heading}>
                  <span className="disp case-nh">{note.heading}</span>
                  <Melt as="span" className="case-nb" text={note.body} />
                </div>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

/** The quiet part. One small, still block: plain words, no effects, almost no decoration. */
export function Quiet() {
  return (
    <aside className="quiet" aria-label="A personal note">
      <p>
        Beyond the complexity,
        <br />
        <span lang="hi">राम</span> — Ram Naam —
        <br />
        is my quieter centre.
        <br />
        Still learning. Still looking up.
      </p>
    </aside>
  );
}

export function About() {
  return (
    <section className="sec block" data-sec="about" id="about" aria-labelledby="about-h">
      <Head kicker="ABOUT ✺ WHO YOU’D WORK WITH" title="Hello, I’m *Aman.*" id="about-h" />
      <div className="grid-2">
        <Melt className="lead-p" text="I’m a software engineer at CodeApto in Bengaluru. I like owning a feature end to end: understanding the business problem, shaping the data, building the interface and the API, and running it on AWS." />
        <div className="col">
          <Melt className="body-p" text="Most of my work sits where correctness matters: billing that has to agree with stock, workflows that must not skip a step, messages that should reach everyone who’s listening. Right now I’m building a procure-to-pay platform at CodeApto with React, TypeScript, Rust and PostgreSQL." />
          <Melt className="body-p" text="Before that I built a full business platform for a cement retailer in Patna, and moved client apps onto AWS. B.E. in Computer Science, AWS Certified Solutions Architect." />
          <div className="row">
            <a href={profile.resume} className="cta cta-ghost cta-sm">Resume (PDF)</a>
            <Link href="/about" className="cta cta-ghost cta-sm">My story</Link>
          </div>
        </div>
      </div>
      <div className="grid-3">
        {habits.map((h, i) => (
          <div className="pr" key={h.title}>
            <Drip className="mono pr-k" style={{ color: `var(--c${i + 1})` }} text={`HABIT Nº ${i + 1}`} />
            <Drip className="disp pr-t" text={h.title} />
            <Melt as="span" className="pr-b" text={h.body} />
          </div>
        ))}
      </div>
      <Quiet />
    </section>
  );
}

export function Services() {
  return (
    <section className="sec block" data-sec="services" id="services" aria-labelledby="svc-h">
      <div className="row-head">
        <Head kicker="WHAT I DO ✺ ONE ENGINEER, EVERY LAYER" title={["One engineer,", "*every* layer"]} id="svc-h" />
        <Drip as="p" className="hint hover-only" text="Move over a card. It tilts toward you." />
      </div>
      <div className="grid-4">
        {services.map((c, i) => (
          <article className="svc" key={c.title} style={{ background: `var(--c${i + 1})` }}>
            <span className="glare" aria-hidden="true" />
            <Drip className="mono svc-k" text={c.kicker} />
            <Wobble as="h3" className="disp svc-t" text={c.title} />
            <Melt className="svc-b" text={c.body} />
            <Link className="mono svc-p" href={c.href}>Proof <span aria-hidden="true">→</span> {c.proof}</Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Fresh({ n }: { n?: string }) {
  return (
    <section className="sec block" data-sec="fresh" id="fresh" aria-labelledby="fresh-h">
      <div className="row-head">
        <Head n={n} kicker="FRESH BUILDS ✺ LIVE LINKS" title={["Fresh off", "the *build*"]} id="fresh-h" />
        <Drip as="p" className="hint hover-only" text="Hover: a server fails, the windows light up, the light moves." />
      </div>
      <FreshCards />
    </section>
  );
}

/** The three fresh builds as cards with their own small scenes. */
export function FreshCards() {
  const { systemLab: a, dreamHome: b, subhangi: c } = fresh;
  return (
      <div className="grid-fresh">
        <a className="feat wide" href={a.href} target="_blank" rel="noopener">
          <div className="art art-sys">
            <svg viewBox={sysArt.viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sysArt.svg }} />
          </div>
          <div className="fbody">
            <Drip className="mono f-k" style={{ color: "var(--c1)" }} text={a.kicker} />
            <Wobble as="h3" className="disp f-t" text={a.title} />
            <Melt className="f-b" text={a.body} />
            <div className="tags">{a.tags.map((t) => <span className="ftag" key={t}>{t}</span>)}</div>
            <span className="go">Open live ↗</span>
          </div>
        </a>
        <a className="feat" href={b.href} target="_blank" rel="noopener">
          <div className="art art-home">
            <svg viewBox={homeArt.viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: homeArt.svg }} />
          </div>
          <div className="fbody">
            <Drip className="mono f-k" style={{ color: "var(--c4)" }} text={b.kicker} />
            <Wobble as="h3" className="disp f-t" text={b.title} />
            <Melt className="f-b" text={b.body} />
            <span className="go">Open live ↗</span>
          </div>
        </a>
        <a className="feat" href={c.href} target="_blank" rel="noopener">
          <div className="art art-flute" aria-hidden="true">
            <span className="flute-t">A home in<br />fluted espresso</span>
          </div>
          <div className="fbody">
            <Drip className="mono f-k" style={{ color: "var(--c3)" }} text={c.kicker} />
            <Wobble as="h3" className="disp f-t" text={c.title} />
            <Melt className="f-b" text={c.body} />
            <span className="go">Open live ↗</span>
          </div>
        </a>
      </div>
  );
}

export function Experience() {
  return (
    <section className="sec block" data-sec="experience" id="experience" aria-labelledby="exp-h">
      <Head kicker="EXPERIENCE ✺ SINCE FEB 2025" title="Where I’ve *built*" id="exp-h" flip />
      <div>
        {experience.map((j, i) => (
          <details key={j.org} open={i === 0}>
            <summary className="acc">
              <span className="acc-h">
                <Drip className="mono acc-k" text={`${j.period.toUpperCase()} · ${j.place.toUpperCase()}`} />
                <Drip className="disp acc-t" text={j.org} />
                <span className="acc-s">{j.title}</span>
                {j.note && <span className="mono acc-n">{j.note}</span>}
              </span>
              <span className="plus" aria-hidden="true">+</span>
            </summary>
            <div className="acc-body">
              {j.points.map((p) => <Melt key={p} className="pt" text={p} />)}
            </div>
          </details>
        ))}
      </div>
      <div className="creds">
        {[...credentials.map((c) => ({ d: c.date, t: c.name })), { d: education.period, t: `${education.degree}, ${education.school}` }].map((c) => (
          <div className="cred" key={c.t}>
            <Drip className="mono cred-d" text={c.d.toUpperCase()} />
            <Drip className="cred-t" text={c.t} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** The four steps of a project, as a compact row under the brief builder. */
export function Steps() {
  return (
    <ol className="grid-steps" role="list" aria-label="How a project runs">
      {processSteps().map((s, i) => (
        <li className="step" key={s.title}>
          <Drip className="num" text={String(i + 1).padStart(2, "0")} />
          <Drip className="disp step-t" text={s.title} />
          <Melt as="span" className="step-b" text={s.body} />
        </li>
      ))}
    </ol>
  );
}

export function Process() {
  return (
    <section className="sec block" data-sec="proc" aria-labelledby="proc-h">
      <Head kicker="PROCESS ✺ HOW WE’D WORK" title={["Four steps,", "*no* surprises"]} id="proc-h" />
      <ol className="grid-steps" role="list">
        {processSteps().map((s, i) => (
          <li className="step" key={s.title}>
            <Drip className="num" text={String(i + 1).padStart(2, "0")} />
            <Drip className="disp step-t" text={s.title} />
            <Melt as="span" className="step-b" text={s.body} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Faq() {
  return (
    <section className="sec block" data-sec="faq" aria-labelledby="faq-h">
      <Head kicker="QUICK ANSWERS ✺ SIX OF THEM" title="Before you *ask*" id="faq-h" size="sm" />
      <div>
        {homeFaq.map((f, i) => (
          <details key={f.q} open={i === 0}>
            <summary className="acc">
              <span className="disp faq-q">
                <Drip className="qn" text={`Q${String(i + 1).padStart(2, "0")}`} />
                {f.q}
              </span>
              <span className="plus" aria-hidden="true">+</span>
            </summary>
            <Melt className="faq-a" text={f.a} />
          </details>
        ))}
      </div>
    </section>
  );
}

export async function Writing() {
  const posts = (await getPublishedPosts()).filter((p) => !p.sample).slice(0, 3);
  if (!posts.length) return null;
  return (
    <section className="sec block" data-sec="writing" id="writing" aria-labelledby="wr-h">
      <div className="row-head">
        <Head kicker="WRITING ✺ FROM THE BLOG" title="Notes from the *workbench*" id="wr-h" size="sm" />
        <Link href="/blogs" className="go">All writing →</Link>
      </div>
      <div className="grid-3">
        {posts.map((p) => (
          <Link className="post" href={`/blogs/${p.slug}`} key={p.slug}>
            <Drip className="mono post-d" text={formatDate(p.dateISO).toUpperCase()} />
            <Drip className="disp post-t" text={p.title} />
            {p.excerpt && <Melt as="span" className="post-b" text={p.excerpt} />}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ContactCard() {
  const reply = terms.replyTime ? `I reply within ${terms.replyTime} with a plan, a timeline and a price.` : "I reply with a plan, a timeline and a price.";
  const price = terms.startingPrice ? ` Projects start from ${terms.startingPrice}.` : "";
  return (
    <section id="contact" className="sec contact-card" data-sec="contact" aria-labelledby="cta-h">
      <span className="peel" aria-hidden="true"><span>AK✺</span></span>
      <Drip as="p" className="kicker" text="CONTACT ✺ ONE EMAIL AWAY" />
      <Wobble id="cta-h" className="disp cta-h" text={["Bring me", "the *problem.*"]} />
      <Melt className="cta-p" text={`Send a short brief. ${reply}${price}`} />
      <div className="row">
        <a href={`mailto:${profile.email}`} className="cta cta-dark cta-mail">{profile.email}</a>
        <Link href="/contact" className="cta cta-line">Contact form</Link>
        <a href={profile.linkedin} className="cta cta-line" rel="me noopener" target="_blank">LinkedIn</a>
        <a href={profile.github} className="cta cta-line" rel="me noopener" target="_blank">GitHub</a>
      </div>
    </section>
  );
}
