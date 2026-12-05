import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Mandala } from "@/components/acid/Ornaments";
import { PageHead } from "@/components/acid/PageHead";
import { TopStage } from "@/components/acid/TopStage";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <div className="lab">
          <TopStage />
          <div className="shell short-page nf">
            <PageHead
              kicker="404 ✺ NOT FOUND"
              title="This page isn’t *built* yet."
              lede="The page may have moved, or the link has a typo. Try the work, the notes, or press / to find a page."
            >
              <p className="row">
                <Link className="cta cta-main cta-sm" href="/">Home</Link>
                <Link className="cta cta-ghost cta-sm" href="/work">Work</Link>
                <Link className="cta cta-ghost cta-sm" href="/blogs">Notes</Link>
              </p>
            </PageHead>
            <div className="nf-wheel sec in vis" data-sec="wheel" aria-hidden="true">
              <Mandala />
              <span className="nf-n disp">404</span>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
