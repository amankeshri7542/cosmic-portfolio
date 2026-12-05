# Design: liquid acid, desi heart

Colourful on the outside, boringly reliable on the inside. The frame is loud: a marbled liquid colour field, a
chrome name, a mandala, a painted truck-art band. Everything a visitor has to read or press sits on calm panels and
stays where it is.

This replaces the earlier "colourful lab" and saffron scroll-story designs. Direction came from a UI/UX audit
(5 Dec 2026), five design directions from Juice (a design model), and Aman's notes on them.

## Four layers, one rule each

| Layer | What lives there | Rule |
| --- | --- | --- |
| Ground | Marbled field, rangoli dots, grain | The only thing that moves all the time, and slowly |
| Frame | Hero, mandala, truck-art band, checkerboard, hover melt | Loud, in short bursts or on scroll |
| Content | Headings, paragraphs, cards, diagrams | Text is whole and visible from the first paint |
| Controls | Navigation, buttons, forms, the dial | Never move, never melt |

## The pieces

| Piece | Where | Notes |
| --- | --- | --- |
| Marbled liquid field | `components/acid/LiquidField.tsx` | One WebGL2 canvas per stage (hero, top of inner pages). Domain-warped noise pulls five ink pools into marbling. A still CSS version paints first (`.stage` in `styles/frame.css`). Starts on idle, compiles off the main thread where it can, draws a fixed pixel budget (60,000 on a phone, 230,000 on a desktop) at 24 to 30 fps, and stops off screen, in a hidden tab, at Still and under reduced motion |
| Chrome name and echoes | `.name.chrome`, `.echoes` in `styles/frame.css` | A gradient clipped to each letter, over four outline copies of the line that stay put while the letters wobble |
| Stack mandala | `Mandala` in `components/acid/Ornaments.tsx` | Three SVG layers that turn against each other; the stack rides the middle ring as medallions that counter-turn and stay upright. Used around the portrait and on the 404 page |
| Truck-art band, dripping checkerboard | `TruckBand`, `CheckerDrips` in `components/acid/Ornaments.tsx` | Server-drawn SVG in the palette inks |
| Text effects | `components/acid/Text.tsx` | `Wobble` (headings), `Drip` (labels), `Melt` (keywords in paragraphs). Letters are never hidden; timing comes from shared classes; a host animates only while it is on screen (`.fx.on`, set by `SiteMotion`) |
| The dial | `components/acid/TripDial.tsx` | Still / Flow / Melt, as `data-motion` on `<html>`: `off`, absent, `melt`. Header, footer and mobile menu |
| Rangs (palettes) | `html[data-pal]` in `styles/acid.css`, `PaletteHalo.tsx` | Nimbu (default), Genda, Mor, UV. Tapping the portrait moves to the next one |
| Melt on hover | `SiteMotion.tsx`, `#melt` filter | One shared SVG displacement filter run for under a second on the image under the mouse. Mouse only |

## Rules that tests or reviews hold

- **Text never waits on an animation.** `tests/e2e/public.spec.ts` loads pages without JavaScript and checks that no
  heading letter is hidden.
- **Still is still.** The same suite sets the dial to Still and asserts nothing is left running.
- **The quiet part has no effects.** The राम block on the home page and the section on /about are plain text in a
  thin frame. Nothing in them animates in any mode, and the test asserts the block holds no effect hosts.
- **Contrast.** Every ink in every rang holds at least 5.7:1 as text on the ground (`#080709`) and as a fill behind
  dark ink (`#0A0A0F`). White text is never set on a bright fill. Colour drift moves through the rang's own inks,
  not through a hue-rotate filter.
- **Safety.** Nothing strobes; no saturated red flickers; the checkerboard is still; no full-screen zoom or spin.
- **One project count.** `content/counts.ts` feeds every page; a test compares it with what /work lists.

## Rang contrast, as chosen

| Rang | Inks (c1 to c5) | Lowest ratio on the ground |
| --- | --- | --- |
| Nimbu | `#E7FF66` `#EA3FC5` `#72A4F8` `#FF6C24` `#3FD0C4` | 5.8 |
| Genda | `#FFC533` `#FF5A3C` `#F04FC8` `#8FE25B` `#4FB7FF` | 6.4 |
| Mor | `#2EE6C8` `#5B8CFF` `#C6F65A` `#B57BFF` `#FFD166` | 6.4 |
| UV | `#B6FF3C` `#C56BFF` `#FF4FB8` `#3FE8FF` `#FFE14D` | 6.6 |

## Home page

Eight sections: hero, case studies (all three on screen), what I do, stack, more builds, about (with the quiet
block), start a project (brief builder and the four process steps), contact. Experience, FAQ and writing live on
/about and /blogs. Section numbers come from a CSS counter.

## Measured

Local production build, 6 Dec 2026, Lighthouse 13.7 mobile preset:

| Page | Performance | LCP | CLS | Total blocking time |
| --- | --- | --- | --- | --- |
| / | 100 | 1.4 s | 0 | 20 ms |
| /work | 100 | 1.4 s | 0 | 10 ms |
| /about | 100 | 1.4 s | 0 | 10 ms |

Accessibility, best practices and SEO: 100 on all three. Playwright: 74 public and accessibility tests on desktop
and Pixel 7, including axe WCAG 2.2 AA on seven pages. Not yet checked: a real phone.
