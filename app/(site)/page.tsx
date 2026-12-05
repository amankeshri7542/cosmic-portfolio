import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CheckerDrips, TruckBand } from "@/components/acid/Ornaments";
import { Drip, Melt } from "@/components/acid/Text";
import { Drips, Hero } from "@/components/home/Hero";
import { About, Cases, ContactCard, FreshCards, Head, Services, Steps } from "@/components/home/Sections";
import { StackExplorer } from "@/components/home/StackExplorer";
import { BriefBuilder } from "@/components/home/BriefBuilder";
import { projectCount } from "@/content/counts";
import { plates, prints } from "@/content/work";
import { stack, SITE_URL } from "@/content/profile";
import { JsonLd, pageMetadata } from "@/lib/seo";

const title = "Aman Keshri (Aman Kumar) — software engineer, Bengaluru";

export const metadata: Metadata = {
  ...pageMetadata(
    "/",
    title,
    "I’m Aman Keshri (Aman Kumar), a software engineer at CodeApto in Bengaluru. I build web apps, APIs, AWS cloud and AI assistants end to end with React, Next.js, Node.js, Rust and PostgreSQL, and take on select freelance projects.",
  ),
  title: { absolute: title },
};

const toolCount = Object.values(stack).reduce((n, items) => n + items.length, 0);
type Vars = CSSProperties & Record<`--${string}`, string>;
// Three shipped projects beside the three fresh builds; everything else lives on /work.
const homePicks = ["shiv-cement", "alexa", "notifications"].map((id) => prints.find((p) => p.id === id)!);
const shown = plates.length + 3 + homePicks.length;

export default function Home() {
  return (
    <div className="lab">
      <Hero />
      <TruckBand />
      <CheckerDrips />
      <div className="wrap">
        <section className="sec block" data-sec="work" id="work" aria-labelledby="work-h">
          <Head kicker="CASE STUDIES ✺ THREE, IN DEPTH" title={["Systems that", "hold *up*"]} id="work-h" size="xl" hint="Every case study has a working simulator you can break." />
          <Cases />
        </section>

        <Services />

        <section className="sec block" data-sec="stack" id="stack" aria-labelledby="stack-h">
          <Head kicker={`TECH STACK ✺ ${toolCount} TOOLS IN 6 LAYERS`} title="Tools I *ship* with" id="stack-h" flip hint="Pick a layer to light it up. Tap any tool to see where I used it." />
          <StackExplorer />
        </section>

        <section className="sec block" data-sec="more" id="builds" aria-labelledby="more-h">
          <div className="row-head">
            <Head kicker={`MORE BUILDS ✺ ${shown} OF ${projectCount} ON THIS PAGE`} title={["More things", "I *built*"]} id="more-h" />
            <Drip as="p" className="hint hover-only" text="Hover: a server fails, the windows light up, the light moves." />
          </div>
          <FreshCards />
          <div className="grid-proj">
            {homePicks.map((p, i) => (
              <a
                key={p.id}
                className="proj"
                href={p.href ?? `/work#${p.id}`}
                {...(p.href ? { target: "_blank", rel: "noopener" } : {})}
                style={{ "--pc": `var(--c${(i % 5) + 1})`, "--pr": `${[-3, 2, -1.5][i]}deg` } as Vars}
              >
                <span className="ph">
                  <Image src={p.image.src} alt={p.image.alt} width={p.image.width} height={p.image.height} sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 420px" />
                  <Drip className="pno" text={`Nº ${String(i + 1).padStart(2, "0")}`} />
                </span>
                <span className="proj-b">
                  <Drip className="mono proj-k" style={{ color: `var(--c${(i % 5) + 1})` }} text={`${p.kind.toUpperCase()} · ${p.date.toUpperCase()}`} />
                  <Drip className="disp proj-t" text={p.title} />
                  <Melt as="span" className="proj-d" text={p.description} />
                  <span className="mono proj-s">{p.tech.join(" · ")}</span>
                  <span className="go">{p.href ? `${p.hrefLabel ?? "Open live"} ↗` : "Architecture project →"}</span>
                </span>
              </a>
            ))}
            <Link className="proj all" href="/work#archive">
              <span className="all-n disp" aria-hidden="true">+{projectCount - shown}</span>
              <span className="disp all-t">See all {projectCount} projects</span>
              <span className="go">On the work page →</span>
            </Link>
          </div>
        </section>

        <About />

        <section className="sec block" data-sec="brief" id="brief" aria-labelledby="brief-h">
          <Head kicker="START A PROJECT ✺ SELECT FREELANCE" title={["Pick, mix,", "*send.*"]} id="brief-h" hint="I take on select projects alongside my work at CodeApto. Pick what you need and I’ll show how I’d build it." />
          <BriefBuilder />
          <Steps />
        </section>

        <ContactCard />
        <Drips lime />
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Projects by Aman Keshri",
          itemListElement: [...plates.map((p) => ({ name: p.name, id: p.id })), ...prints.map((p) => ({ name: p.title, id: p.id }))].map((x, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: x.name,
            url: `${SITE_URL}/work#${x.id}`,
          })),
        }}
      />
    </div>
  );
}
