import Image from "next/image";
import Link from "next/link";
import { Drip, Melt, Wobble } from "@/components/acid/Text";
import { LiquidField } from "@/components/acid/LiquidField";
import { Mandala } from "@/components/acid/Ornaments";
import { PaletteHalo } from "@/components/acid/PaletteHalo";
import { projectCount } from "@/content/counts";
import { profile } from "@/content/profile";

/** The hero: a chrome name over the marbled field, and the portrait in a mandala that carries the stack. */
export function Hero() {
  return (
    <section className="hero stage sec in vis live" data-sec="top" aria-labelledby="hero-name">
      <LiquidField />
      <div className="wrap">
        <div className="hero-row">
          <div className="hero-copy">
            <Drip as="p" className="kicker tagk" text="SOFTWARE ENGINEER · CODEAPTO · BENGALURU" />
            <Wobble
              as="h1"
              id="hero-name"
              className="name chrome"
              text={["Aman", "Keshri"]}
              melt={0.14}
              echo
              label="Aman Keshri (Aman Kumar), software engineer at CodeApto"
            />
            <p className="hero-claim">
              I build <em>full-stack products</em> end to end, from the shop counter to{" "}
              <span className="circ">
                the cloud.
                <svg viewBox="0 0 200 70" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength={1} d="M150 8 C 90 -2, 12 8, 8 34 C 4 60, 120 68, 178 52 C 206 42, 196 14, 140 10 C 110 8, 70 12, 52 16" />
                </svg>
              </span>
            </p>
            <Melt
              className="hero-lede"
              text="The interface, the API, the data model and the cloud it runs on, with applied AI where it earns its place. Colourful on the outside, boringly reliable on the inside."
            />
            <div className="row">
              <a href="#work" className="cta cta-main">See my work <span aria-hidden="true">→</span></a>
              <Link href={profile.resume} className="cta cta-ghost">Resume</Link>
            </div>
            <p className="hero-side">
              <a href="#brief"><span aria-hidden="true">≡</span> Open to select freelance projects</a>
            </p>
          </div>
          <PaletteHalo>
            <Mandala />
            <span className="portrait">
              <Image src="/about/aman-halo.webp" alt="Portrait of Aman Kumar Keshri" width={480} height={480} priority fetchPriority="high" sizes="(max-width: 600px) 44vw, 250px" />
            </span>
          </PaletteHalo>
        </div>
        <ul className="facts" role="list">
          <li className="fact">AWS Certified<br />Solutions Architect</li>
          <li className="fact">Software Engineer at<br /><b className="fact-a">CodeApto</b></li>
          <li className="fact">
            <Drip className="disp fact-n" text={String(projectCount)} />
            projects built
          </li>
          <li className="fact">My AI speaks<br /><b className="fact-b">Hindi, English and Hinglish</b></li>
        </ul>
      </div>
    </section>
  );
}

export function Drips({ lime = false }: { lime?: boolean }) {
  // Fixed layout (no randomness at render time): 16 drips across the band.
  const w = [22, 16, 27, 18, 25, 15, 29, 20, 17, 26, 19, 23, 14, 28, 21, 24];
  const h = [64, 41, 88, 52, 76, 35, 95, 47, 58, 82, 39, 70, 44, 90, 55, 66];
  return (
    <div className={lime ? "drips lime sec" : "drips"} data-sec={lime ? "drips" : undefined} aria-hidden="true">
      {w.map((wd, i) => {
        const d = `${(-((i * 37) % 55) / 10).toFixed(1)}s`;
        return (
          <span key={i} className="drip" style={{ left: `${3 + i * 6.1 + ((i * 7) % 3)}%`, width: wd, height: h[i], animationDelay: d }}>
            <span className="drop" style={{ animationDelay: d }} />
          </span>
        );
      })}
    </div>
  );
}
