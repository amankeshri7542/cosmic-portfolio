import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Plate } from "@/components/plates/Plate";
import { CommitSim } from "@/components/sims/CommitSim";
import { GateSim } from "@/components/sims/GateSim";
import { FanoutSim } from "@/components/sims/FanoutSim";
import { ViewSwitch } from "@/components/plates/ViewSwitch";
import { ContactSheet } from "@/components/prints/ContactSheet";
import { plates, prints } from "@/content/work";
import { pageMetadata } from "@/lib/seo";
import { CheckerDrips, TruckBand } from "@/components/acid/Ornaments";
import { TopStage } from "@/components/acid/TopStage";
import { PageHead } from "@/components/acid/PageHead";
import { Drip } from "@/components/acid/Text";
import { Blueprint, Head, ContactCard, Fresh } from "@/components/home/Sections";
import { erp, fanout, p2p } from "@/components/home/art";
import { projectCount, projectParts } from "@/content/counts";
import { Drips } from "@/components/home/Hero";
import styles from "./work.module.css";

export const metadata: Metadata = pageMetadata(
  "/work",
  "My work — case studies and projects",
  "I’m Aman Keshri (Aman Kumar), a software engineer at CodeApto. My case studies: a retail ERP built on PostgreSQL transactions, a guarded procure-to-pay workflow, serverless real-time messaging on AWS, and applied-AI products.",
);

const cases = {
  "hardware-erp": {
    sim: <CommitSim />, ink: 1, tryIt: "Try it: sell a bag, then pull the plug halfway. Or race two counters for the last bag.",
    figure: <Blueprint wide fig={erp} caption="// one sale, every layer" tag="HARDWARE STORE ERP · SIMPLIFIED" label="Simplified diagram of the Hardware Store ERP: browser, CloudFront, an Express API, PostgreSQL on RDS for the sale transaction, and a BullMQ queue with a PDF worker writing to private S3." />,
  },
  procurement: {
    sim: <GateSim />, ink: 2, tryIt: "Try it: release the PO as the requester. The server refuses. Then walk it through the gates.",
    figure: <Blueprint fig={p2p} caption="// money only moves through gates" tag="PROCURE-TO-PAY · SIMPLIFIED" label="Simplified purchase-order states: draft, submitted, approved, PO released. Only an approver can approve, and rejected requests go back to draft." />,
  },
  vartalaap: {
    sim: <FanoutSim />, ink: 3, tryIt: "Try it: knock B offline and send. Then switch to Promise.all and send again.",
    figure: <Blueprint fig={fanout} caption="// one goes quiet, the rest still hear" tag="VARTALAAP · SIMPLIFIED" label="Simplified real-time fan-out: clients connect through API Gateway WebSockets with Cognito, a Lambda fans messages out, and a closed connection is recorded while the rest are delivered." />,
  },
} as const;

export default function WorkPage() {
  return (
    <div className="lab">
      <TopStage />
      <div className="wrap">
        <PageHead
          kicker="WORK ✺ CASE STUDIES & PROJECTS"
          title={["Systems that hold,", "and the things *around* them."]}
          lede="Three systems I built, each with a working model you can poke, break and reset. Below them, everything else: business platforms, applied AI, cloud infrastructure and small sharp tools."
        >
          <nav aria-label="On this page" className={styles.jump}>
            {plates.map((p, i) => (
              <a key={p.id} href={`#${p.id}`} style={{ "--sc": `var(--c${i + 1})` } as CSSProperties}>
                <span aria-hidden="true">{p.plate}</span> {p.name}
              </a>
            ))}
            <a href="#fresh" style={{ "--sc": "var(--c4)" } as CSSProperties}><span aria-hidden="true">✦</span> Fresh builds</a>
            <a href="#archive" style={{ "--sc": "var(--c1)" } as CSSProperties}><span aria-hidden="true">✺</span> All projects</a>
          </nav>
          <div className={styles.view}>
            <span className="label">Read it as</span>
            <ViewSwitch />
          </div>
          <p className="hint">
            {projectCount} projects in all: {projectParts.caseStudies} case studies, {projectParts.fresh} fresh builds and {projectParts.shipped} shipped.
          </p>
        </PageHead>
      </div>

      <TruckBand words={["POKE", "BREAK", "RESET", "REPEAT"]} />
      <CheckerDrips />

      <div className="wrap">
        {plates.map((p) => {
          const c = cases[p.id];
          return <Plate key={p.id} plate={p} instrument={c.sim} ink={c.ink} tryIt={c.tryIt} figure={c.figure} />;
        })}

        <Fresh n="✦" />

        <section id="archive" aria-labelledby="sheet-title" className={`sec block ${styles.archive}`} data-sec="more">
          <div className="row-head">
            <Head n="✺" kicker={`MORE PROJECTS ✺ ${prints.length} SHIPPED`} title={["Every project,", "*frame* by frame."]} id="sheet-title" />
            <Drip as="p" className="hint" text="Search by tool, or open a card for how it’s built." />
          </div>
          <ContactSheet prints={prints} />
        </section>

        <ContactCard />
        <Drips lime />
      </div>
    </div>
  );
}
