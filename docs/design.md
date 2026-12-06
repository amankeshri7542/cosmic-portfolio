# Design: "Build a product with me"

Every visitor gets the same story. The home page builds one product in front of them as they scroll —
interface → API → data → ship to the cloud → applied AI → running — and each step names the tools Aman used,
what he actually knows about them, and the real project where he did it. Then: shipped projects, experience,
writing, and an invitation to build theirs.

- Look: dark, precise, one warm accent. Near-black panels on a faint engineering grid; saffron (#FF9F1C) marks
  action and data in motion; green (#3DDC97) only means "done / healthy". Type: Bricolage Grotesque (display and
  text, optical sizes) and JetBrains Mono (code, labels, the build log). Real tech logos from Devicon (MIT).
- Stage: `components/story/Stage.tsx` — an SVG billing app for a hardware store (the shape of the real ERP): invoice
  screen → API with auth/role/state checks → one PostgreSQL transaction writing invoice, stock and ledger together,
  plus a Redis queue → Docker, a CI pipeline and AWS → a RAG assistant answering a Hinglish stock question.
- Motion: `components/story/StoryMotion.tsx` — GSAP ScrollTrigger scrubs each step against its chapter (scrolling back
  un-builds it); MotionPath packets travel the wires; Lenis smooths wheel scrolling on desktop. GSAP loads after
  hydration. Reduced motion and no-JS show the finished product; chapter text is ordinary HTML in reading order.
- Content: `content/story.ts` (story), `content/profile.ts` and `content/work.ts` (verified facts). No invented metrics.

## The visitor's own run (interactive layer)

The visitor is the first customer of the product being built. One client store (`components/story/store.ts`) carries
their choices through every layer, so each step works on the same bill:

| Step | What they do | What it proves |
| --- | --- | --- |
| Interface | Name their shop, add items; the bill and total update on the stage | React UI, state carried end to end |
| API | Send the invoice as cashier or intern; auth → role → state checks light up; 201 / 403 / 422 | RBAC and guarded transitions, enforced server-side |
| Data | Commit; cut the power (rollback); turn the transaction off (stock and invoice land, ledger never does: out of sync) | PostgreSQL transactions, row locks, why atomicity matters |
| Ship | Push to main; break a test and the pipeline stops before production; versions bump | CI/CD with GitHub Actions and Docker |
| Applied AI | Ask in Hinglish; answers come from this page's stock and ledger, including their sale | RAG grounded in business data (simulated, labelled) |
| Run | Kill api-1; traffic moves to api-2 and it recovers | Health checks and failure containment |

Each chapter has a "Your turn" panel with one or two variables, a spoken result line that explains what just happened,
and small goals (11 in total), following samwho.dev / Sam Rose's "now try to break it" pattern. "Read the code" shows
a real-shaped snippet per layer (Rust/Axum, SQL transaction, GitHub Actions…), highlighted at build time.

After the story, a thermal receipt prints the visitor's run (bill, refusals, rollbacks, versions, recoveries, goals),
and a brief builder turns "what do you need built?" into a plan with past projects as proof and a prefilled
contact message. The step rail is clickable; a "Motion on/off" toggle sits beside the OS reduced-motion setting.

Deliberately not added (research: high gimmick risk): terminal/OS metaphors, invented metrics, a live LLM.

Verification on the local production build (10 Oct 2026): lint and types clean; 73/73 unit + integration;
72/72 Playwright (desktop + Pixel 7): a full interactive run, keyboard operation, brief → contact prefill, Motion
toggle, scroll build and un-build, reduced motion, no-JS, axe WCAG 2.2 AA on every page, and the full publishing
workflow. Lighthouse mobile: home 91, work 94 performance; best practices and SEO 100; CLS 0.

## The painted night

Added December 2026 on top of the colourful-lab design, which it does not change. The idea: the lab is a room at
night; behind its wall is a painted night sky; one frame on the wall is a window onto it; you can climb through
and fly a kite. Starry Nightrider (starrynightrider.com) was the inspiration for the threshold and the brush-stroke
look. Nothing of theirs is used: no scan, shader, character or wording.

| Piece | Where | Notes |
| --- | --- | --- |
| The sky | `components/night/NightSky.tsx`, `shader.ts` | One fixed WebGL 2 canvas behind every public page, one fragment shader, no images. Dabs are laid in rows along a stream function; stars and the page's own "stones" (portrait, cursor, kite) deflect the stream; whorls are Archimedean arms with arc-length dabs. |
| Staying out of the way | `styles/night.css`, the end of the shader | The canvas is blended with `lighten` over the page's glows (which move under it when `html.sky` is set), and its light is held under a ceiling behind the reading column. In the dimmed area warm inks are swapped for cool ones (dark lime reads as olive). Measured on the home page, leaving out the window and the portrait where no text sits: where the page was dark, 0.16% of samples at 1440 px wide and 0.04% at phone width rise above the luminance that keeps the small pink labels at 4.5:1. |
| Budgets | `NightSky.tsx` | Idle start, shader compiled off the main thread where supported, 420k pixels on phones, 700k on tablets and 880k elsewhere, 24 to 30 frames a second, nothing while the tab is hidden. A slow device gets one coat of paint, then fewer pixels, then a still. No sky at all on software rendering (`html.no-sky`). |
| One palette | `NightSky.tsx`, `Ride.tsx` | The page's four inks rotate when the portrait is tapped; the sky does not follow. It reads the inks as first dealt, so the night stays blue under every rotation (rotated, its base coat turned olive and brown). |
| Still mode | same | "Pause motion" and `prefers-reduced-motion` stop the clock and the parallax; the picture is redrawn only when the page moves across it. |
| No WebGL 2 | `Window.tsx` | The page is as it was. The window shows `public/night/still.webp` and does not offer the ride. |
| The window | `components/night/Window.tsx`, home `#night` | An ink-gradient ring with an empty middle; the shader paints that rectangle at full strength (`night.windowEl`). |
| The kite ride | `components/night/Ride.tsx`, `RideHost.tsx`, `KiteButton.tsx` | Loaded on demand and mounted once, in the site layout: the window on the home page and the kite button in the header both open it, from any page, and the opening grows out of whichever was pressed. A modal dialog: arrow keys, WASD or drag. Sparks caught close together build a streak (worth 2 to 5 times as much) and the sky's colours start to swing between teal and pink; a prism folds the sky into a six-way kaleidoscope round the kite for nine seconds and doubles everything; rings spread through the paint from each catch. Five stars are pages (also plain buttons in the list); Enter opens one; visiting all five stops a clock and the best time is kept. Esc, Back or any change of page lands it. Best run and best time in `localStorage` (`kite-best`, `kite-best-time`). No sound, and nothing is sent except one anonymous `kite_open` count. Under reduced motion or Pause motion the colour swing and the kaleidoscope stay off. |
| The portrait | end of the shader, `u_halo` | Where the portrait stands beside the text (wide screens), its neon rings carry on outward as four rings of dabs; the space under it, where its caption sits, is left clear. |
| Wayfinding | `components/night/Wayfinder.tsx` | Home page only, and only on screens 1860 px and wider, where the page has a real margin: a pill in the bottom right corner with the next section and how far down it is. It never sits on the content. |

## Additions, December 2026 (second round)

His notes on the live site, and what each became. The design itself was left as it is.

| Asked for | What was done | Where |
| --- | --- | --- |
| Real screenshots of the projects | Every project with a live address now shows a capture of that address (taken 6 December 2026), under the same ink-and-halftone tint as before; it clears on hover, and on a touch screen while the card crosses the middle of the screen. Fresh builds show screenshots in place of the drawn art (the art is still the fallback). Chef Arti added as a ninth project. | `public/work/`, `content/work.ts`, `content/services.ts`, `styles/shots.css`, `components/prints/` |
| Tech stack "too simple" | The stack is drawn as a rack: six units in the four inks, tools as black keycaps, and a cream tag that says where a tool was used. Beside the rack on wide screens; inside the tapped unit on narrow ones, with the page held still under the finger. A layer tab lights one unit and brings it to eye level (a glide, then a ring round the unit and a ripple through its keys; with motion off the page just goes there). The tabs are one row that pins itself under the header while the rack is on screen and scrolls sideways where it does not fit, so the next layer is always one press away. With a layer lit, the Tab key goes from the tabs straight to that layer's keys. | `components/home/StackExplorer.tsx`, `styles/stack.css` |
| A kite button in the header, a more interesting ride | See the painted night above. | `components/night/` |
| A private dashboard | The studio at `/write`: Overview, Writing (the editor as it was), Messages, Site. See below. | `components/write/`, `lib/studio/`, `app/api/studio/` |
| Remove the scroll bar under the header, the RSS links, and a certification he does not hold | Removed. The feed itself still exists at `/blogs/rss.xml`. | |

### The studio

One sign-in at `/write` (the editor password), then four views; the address keeps the view (`?view=messages&id=12`).

- **Overview.** Visitors and page views for today, 7 and 30 days; a visitors-per-day chart with a table behind it; top
  pages, referring sites, countries, devices; kite rides; unread messages; drafts and published counts.
- **Writing.** The publishing desk, unchanged.
- **Messages.** The contact form's inbox: read and unread, spam, reply by email, delete.
- **Site.** Availability (open, limited, closed, and an optional line of his own) which drives the line and the
  badge in the hero; the résumé PDF (`/resume.pdf` and a Download button on `/resume` exist only while a file is
  uploaded); a read-only status panel; sign out other browsers.

Counting visitors: `components/Beacon.tsx` posts the path to `/api/hit` on each page view. No cookie, no storage,
no IP address and no user agent are kept. A visitor is a 16-character HMAC of (day, address, browser) keyed with a
server secret; the day is part of it, so the same person cannot be linked from one day to the next. Days are
counted in India time. Not counted: bots and link previewers, prefetches, anyone sending Do Not Track or Global
Privacy Control, and the owner while signed in. Limits: 1 KB per beacon, 90 per address per ten minutes, 300 per
visitor per day, 50,000 a day in all; rows older than 400 days are deleted.

Set-up: the studio needs `db/migrations/0002_studio.sql` (two new tables and one new column, nothing else
touched). The Overview offers a **Finish setup** button that applies it under the same lock as
`scripts/migrate.mjs`; until then nothing is counted and the public site reads as before.

Verification of this round on the local production build (6 December 2026): types and lint clean; 119 of 119
unit and integration tests; 121 browser checks on desktop and phone (92 with software rendering, as CI runs
them, where the 30 that need the live sky skip); 16 publishing and studio journeys against a local database;
axe with no WCAG 2.2 AA violations on every studio view; nothing moving after load on six pages at two widths.
Lighthouse, mobile: home and `/work` 100 for performance, accessibility, best practices and SEO; `/resume` 99
and `/about` 96 for performance; layout shift 0 everywhere.

Lighthouse, mobile, local production build, December 2026: home 97 performance (total blocking time 160 ms),
`/work` 100, `/about` 99; accessibility 100 and layout shift 0 on all three. End-to-end: `tests/e2e/night.spec.ts`
(28 checks over desktop and phone, including a lost graphics context mid-ride, reduced motion, no WebGL 2 and
no JavaScript).
