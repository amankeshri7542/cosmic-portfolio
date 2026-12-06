# amankeshri.com

Aman Kumar's portfolio, blog and private publishing desk.

- Home: a scroll story that builds one product in front of you — interface, API, data, cloud, applied AI, running —
  naming the tools, what Aman knows about them, and the real project behind each step. GSAP ScrollTrigger + SVG.
- Work: three engineering case studies with working instruments you can break (transactions and row locks, guarded
  workflow transitions, fan-out with `Promise.allSettled`), plus every other project.
- Blog rendered by one Markdown pipeline (unified + Shiki), statically cached and invalidated by tag on publish.
- `/write`: the private studio. One sign-in, four views:
  - Overview: visitors and page views counted on this site's own database, with no cookies and no stored
    addresses (see `docs/design.md`), plus unread messages and article counts.
  - Writing: an editor with autosave, an on-device mirror, conflict handling, revisions, image uploads, private
    preview links, publish/unpublish, and slug renames with permanent redirects.
  - Messages: the contact form's inbox.
  - Site: availability, the résumé PDF, and a status panel.

## Stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript, plain CSS (tokens, modules, cascade layers),
GSAP + Lenis for motion, postgres.js on Neon, Vercel Blob, nodemailer. Tests: Vitest and Playwright (+ axe).

## Commands

```bash
npm run dev          # http://localhost:3000
npm run build && npm start
npm run lint && npm run typecheck
npm test             # unit + integration (needs a local Postgres for integration tests)
npm run e2e          # Playwright against `next start` on :3001
npm run db:migrate   # apply db/migrations (refuses production without explicit flags)
```

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | Postgres (Neon in production; any local Postgres in development) |
| `EDITOR_PASSWORD_HASH` | `npm run -s hash-password` output. On Vercel, paste it as it is. In a `.env` file escape each `$` as `\$`; the same goes for a value passed on the command line while a `.env` file also defines the key (Next's loader expands `$…` in both cases) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob for editor uploads and the résumé PDF |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail transport for the contact form; `CONTACT_TRANSPORT=log` to only log |
| `CONTACT_SECRET` | Signs the contact form's timing token and keys the daily visitor count (falls back to the password hash) |
| `SHORTENER_ORIGIN` | URL-shortener app mounted at `/url-shortner`, `/api/shorten` and 6-character codes |

Without a database the site reads the seed essays in `content/posts/`.

The studio's own tables come from `db/migrations/0002_studio.sql`. Apply it with `npm run db:migrate`, or sign
in at `/write` and press **Finish setup** on the Overview, which runs the same file under the same lock.

## Layout

```
app/(site)/    public pages (home, work, about, blogs, contact, preview)
app/write/     the private studio        app/api/   contact, health, hit, editor/*, studio/*
components/    story, home, plates, sims, prints, blog, write, night (the painted sky, its window, the kite ride)
content/       verified profile and project data
lib/           db, posts, markdown, seo, editor/*, studio/*
components/story  the home scroll story   motion/    optional, idle-loaded enhancements
db/migrations  additive SQL               scripts/   migrate, seed, stars, poster, subset font
tests/         unit, integration, e2e
```

Design and verification notes: `docs/design.md`.
