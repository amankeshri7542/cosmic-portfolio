# amankeshri.com

Aman Keshri's portfolio, notes and private publishing desk. Aman is a software engineer at CodeApto, Bengaluru.

- Home: a chrome name over a marbled liquid colour field, the portrait in a mandala that carries the stack, then
  eight sections: case studies, what I do, stack, more builds, about, a brief builder and contact.
- Work: three engineering case studies with working instruments you can break (transactions and row locks, guarded
  workflow transitions, fan-out with `Promise.allSettled`), plus every other project.
- A three-stop dial, Still / Flow / Melt, sets how much moves. Paragraphs, navigation and buttons never do.
- Notes rendered by one Markdown pipeline (unified + Shiki), statically cached and invalidated by tag on publish.
- `/write`: a private editor with autosave, an on-device mirror, conflict handling, revisions, image uploads,
  private preview links, publish/unpublish, and slug renames with permanent redirects.

## Stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript, plain CSS (tokens, modules, cascade layers),
one hand-written WebGL2 shader for the liquid field, Lenis for wheel smoothing on desktop, postgres.js on Neon,
Vercel Blob, nodemailer. Tests: Vitest and Playwright (+ axe).

## Commands

```bash
npm run dev          # http://localhost:3000 (needs the Postgres in .env.local)
DATABASE_URL= npm run dev   # the same site on its built-in seed essays, no database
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
| `EDITOR_PASSWORD_HASH` | `npm run -s hash-password` output (escape `$` as `\$` in `.env` files) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob for editor uploads |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail transport for the contact form; `CONTACT_TRANSPORT=log` to only log |
| `CONTACT_SECRET` | Signs the contact form's timing token |
| `SHORTENER_ORIGIN` | URL-shortener app mounted at `/url-shortner`, `/api/shorten` and 6-character codes |

Without a database the site reads the seed essays in `content/posts/`.

## Layout

```
app/(site)/    public pages (home, work, about, blogs, contact, preview)
app/write/     the private editor        app/api/   contact, health, editor/*
components/    acid (the frame: liquid field, mandala, band, text effects, dial), home, plates, sims, prints, blog, write
content/       verified profile and project data; counts.ts is the one project number
lib/           db, posts, markdown, seo, editor/*
styles/        global.css (tokens, base), acid.css (components), frame.css (the Acid v2 frame)
motion/        optional, idle-loaded enhancements
db/migrations  additive SQL               scripts/   migrate, seed, subset font
tests/         unit, integration, e2e
```

Design and verification notes: `docs/design.md`.
