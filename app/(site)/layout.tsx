import { Suspense } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Enhance } from "@/components/Enhance";
import { SiteMotion } from "@/components/acid/SiteMotion";
import { NightSky } from "@/components/night/NightSky";
import { RideHost } from "@/components/night/RideHost";
import { Beacon } from "@/components/Beacon";
import { JsonLd, personLd, websiteLd } from "@/lib/seo";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Suspense fallback={null}><NightSky /></Suspense>
      <SiteHeader />
      <main id="main" tabIndex={-1}>{children}</main>
      <SiteFooter />
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [personLd, websiteLd] }} />
      <Suspense fallback={null}><Enhance /></Suspense>
      <Suspense fallback={null}><SiteMotion /></Suspense>
      <Suspense fallback={null}><RideHost /></Suspense>
      <Suspense fallback={null}><Beacon /></Suspense>
    </>
  );
}
