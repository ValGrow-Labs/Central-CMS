# News Automation for the Central CMS: Design

Date: 2026-12-11
Status: builder check done, user decisions included (Coolify hosting, self-hosted Supabase,
5-day retention, Claude only); waiting for final approval

## Intent

Five news sites (AI Watch MENA, Dubai Startups Daily, Gulf SaaS Review, MENA Cyber Wire,
Saudi Future Tech) need a steady supply of articles found automatically from news sources.
A colleague built an automation for this, but its code isn't available to us. That code is the
"AI-News-Automation" repo that this CMS's comments refer to. As of 2026-12-11 our team has taken
over the project. We build our own automation inside this repo, own the database schema here,
and make the Central CMS the single place where every article is reviewed and published.

The deadline is today (2026-12-11). Today's target is the automation plus CMS review and
publishing, working end to end. Connecting the five sites follows and may run into tomorrow.

## The flow

```
news feeds ──> automation run ──> Supabase (Postgres) ──> CMS Review/Publishing ──> public API ──> 5 sites
               (every 2 hours)     status: pending_review     a human approves         published,
                                   marked "AI draft"          and publishes            visible 7 days
```

## Order of work (user's decision: "first make everything set and working")

1. **Foundation (local).** Schema, publish rules, seed data and first admin user, running on a
   local Supabase stack (Supabase CLI `supabase start` in Docker Desktop, the same services as
   the self-hosted Supabase on Coolify). The CMS runs locally against it with login,
   review and publishing working.
2. **Automation (local).** The automation and cleanup scripts and their tests, run against the
   local stack.
3. **Coolify readiness and deploy, last (user's decision: "build first, deploy at the end").**
   Dockerfile, health route, deploy checklist, tested as a local container. Then the user
   deploys Supabase and the CMS on Coolify, applies the same migrations, and adds the two
   scheduled tasks. Domains are decided at this point.
4. **Sites.** Each site reads from the deployed CMS, one at a time.

Each phase ends with something working that the user can open and check before the next starts.

## Goals

1. A script (`npm run automation`) that, for each of the five websites:
   - reads that site's list of news feeds;
   - skips stories already saved for that site (same source link) and near-duplicates
     (very similar title on the same site in the last few days);
   - asks Claude to decide whether the story fits the site and, if so, to write an original
     article that credits and links the source;
   - saves the result as an article with `status = 'pending_review'`, `generation_meta`
     `{ created_by: "backend", model, prompt_version, ai_generated: true }`, and one
     `article_sources` row (`source_url`, `source_title`, `publisher`, `is_primary = true`).
     The existing Review page already shows these as "AI draft (model)" with their sources.
2. The CMS and the automation are hosted on Coolify (self-hosted, v4). A Coolify scheduled task
   on the CMS application runs the script every 2 hours inside the CMS container. It can also be
   run by hand from the container terminal in Coolify, and locally with the same command.
3. The repo is ready to deploy on Coolify: Dockerfile, health check route, documented
   environment variables, and a deploy checklist (see "Hosting on Coolify").
4. Database setup that works whether or not a Supabase project with the CMS tables already
   exists (see "Database").
5. After goals 1–4 work: each site reads its published articles from the CMS public API,
   one site at a time.

## Non-goals (today)

- Publishing without human approval. Every AI draft waits on the Review/Publishing pages.
- Generating images, or copying images from source sites (copyright). Drafts have no featured
  image, and editors add one in the CMS if they want.
- Posting to social media or sending newsletters.
- Removing the sites' own admin panels (Saudi Future Tech has one). They become unused for
  automated news, but stay in place.

## Anti-goals (would count as failure even if it "works")

- Copying source articles verbatim or near-verbatim.
- Invented facts, quotes or figures that aren't in the source.
- Anything reaching a public site without passing review.
- Secret keys (Supabase service role key, Anthropic API key) in client code, in
  `NEXT_PUBLIC_*` variables, or committed to the repo. This repo is public on GitHub.
- A run that fails silently. Failures must show up in Coolify's scheduled-task history as a failed run
  with a readable message.

## Constraints and existing facts

- Stack: Next.js 14 + TypeScript + Supabase (`@supabase/supabase-js`). Node 22 locally.
- Tables the CMS already reads and writes: `websites`, `website_domains`, `website_settings`,
  `website_categories`, `website_tags`, `articles`, `article_tags`, `article_sources`,
  `approvals`, `publishing_logs`, `media_assets`, `user_profiles`, `website_memberships`.
  Column shapes are in `src/lib/types.ts`, plus `articles.generation_meta` (jsonb),
  `articles.expires_at`, and the `article_sources` columns listed above.
- The CMS uses Supabase Auth with row-level security. Only an active `super_admin` in
  `user_profiles` can use the dashboard (`src/lib/supabase/middleware.ts`).
- The public API (`/api/public/articles`, `/api/public/articles/<slug>`, `/categories`,
  `/sitemap`) returns only published articles within their 7-day window. It uses the
  publishable key with no user session.
- Article `content` is stored as text. The automation writes simple HTML (`<p>`, `<h2>`,
  `<ul>`, `<a>`).
- Hosting is Coolify v4 (user's decision). See "Hosting on Coolify".
- The automation writes with the Supabase service role key, server-side only (a Coolify
  runtime-only variable, or local `.env.local` that is never committed). It bypasses row-level security, so the
  script does its own checks.
- MENA Cyber Wire already has working feed code (`fast-xml-parser`, feeds from SecurityWeek,
  Dark Reading, BleepingComputer, The Record, Google News queries). Reuse the approach and
  those feeds for that site.

## Approaches considered

1. **Sites read from the Central CMS (chosen).** The automation writes drafts to Supabase,
   humans approve in the CMS, and the sites fetch from the CMS public API. One review place.
   The CMS was already built for this. Each site needs a small change to read from the API.
2. **The CMS copies articles into each site's own storage.** Sites stay unchanged, but we'd
   need five different writers (JSON files, a separate Postgres, a Node server), and sites
   that store articles in files need a redeploy for every article. Rejected: brittle and slow.
3. **The automation writes straight into each site and skips the CMS.** Rejected: it throws
   away the CMS and human review.

Where the automation runs (the user decided on Coolify hosting):

- **Coolify scheduled task on the CMS application (chosen).** It runs a command inside the
  running CMS container on a cron schedule, with run history and a configurable timeout
  (60–36000 s). It shares the CMS's environment, so all secrets live in one place (Coolify).
  Nothing secret goes to GitHub, which matters because the repo is public.
- **GitHub Actions on a schedule.** Rejected: secrets would live in two places (GitHub and
  Coolify), for no benefit once we have a server.
- **A separate Coolify app or container just for the automation.** Rejected for today: it
  would be a second deploy to keep in sync with the same code. We can split it out later if
  runs get heavy.
- Change from the conversation: the "Run now" button in the CMS is deferred. Today a manual
  run is `npm run automation` from the CMS container's terminal in Coolify. Because Coolify
  runs the CMS as a long-lived Node server, a CMS button that starts a run in the background
  is feasible later, with a guard so two runs never overlap.

## Design

### Feed configuration

One file, `automation/sources.ts` (or `.json`), keyed by website slug. Each site has a list of
feeds (`{ name, url }`) and a short topic description used in the prompt (for example, Gulf SaaS
Review: "SaaS and B2B software companies, funding and launches in the GCC"). There are also
per-site limits: `maxDraftsPerRun` (default 3) and `lookbackHours` (default 48; older feed items
are ignored).

Starting feeds: MENA Cyber Wire reuses its existing list. For the other four, the builder picks
3–6 reputable feeds each (regional tech/business press, Google News RSS search queries on the
site's topic). The user can edit the list at any time without touching code.

### One run

For each active website in the `websites` table that has a config entry:

1. Fetch all feeds in parallel with a timeout. A failing feed is logged and skipped. It
   doesn't stop the run.
2. Normalize items to `{ title, url, summary, publishedAt, publisher }`. Drop items older than
   `lookbackHours`.
3. Drop items already handled for this website: URL present in `automation_seen_items`
   (any outcome: drafted, off-topic, refused, failed) or in `article_sources.source_url`.
   This stops the same off-topic story being sent to Claude every 2 hours. Every candidate
   Claude looks at gets a `automation_seen_items` row with its outcome. Drop items whose title closely matches an article on the same website
   from the last 3 days (case-insensitive, punctuation stripped; exact algorithm is the
   builder's call).
4. Take the newest remaining items, up to `maxDraftsPerRun`, plus a small buffer to allow for
   stories Claude rejects as off-topic.
5. For each candidate, call Claude (below). If it says the story is off-topic, skip it. Otherwise
   build the article row: unique slug per website, `category_id` from the site's existing
   categories (Claude picks from the given list, or null), `author` from
   `website_settings.settings.default_author` (fallback: the site name + " Staff"),
   SEO fields from Claude's output, `canonical_url` null, `allow_indexing` and
   `include_in_sitemap` true, `status = 'pending_review'`.
6. Insert the article and its `article_sources` row. If the second insert fails, delete the
   article so no article is left without a source.
7. Print a summary per site: fetched, skipped as duplicate, rejected as off-topic, drafted,
   failed. Exit non-zero if every site failed (for example, bad credentials), so Coolify marks
   the scheduled run as failed in "Recent executions".
8. Never run two at once: before starting, take a Postgres advisory lock (or an equivalent
   lock row). If a previous run is still going, exit cleanly with a message.

### Claude call

- Provider: Claude only (user's decision). The API key comes from a Claude Console account
  (platform.claude.com, billed per use). A claude.ai subscription doesn't provide server API
  keys.
- SDK: `@anthropic-ai/sdk`. Model `claude-opus-5-5`, effort set explicitly (`medium`; tune
  later), adaptive thinking (the default on this model). Server-side refusal fallback on
  (`server-side-fallback-2026-07-01`, `fallbacks: "default"`).
- Structured output (`output_config.format`, JSON schema). Fields: `relevant` (boolean),
  `reason`, `title`, `excerpt` (1–2 sentences), `content_html`, `seo_title`,
  `meta_description` (≤ 160 chars), `focus_keyword`, `category_slug` (one of the given
  slugs, or null).
- Input: the site's name, topic and audience; the feed item's title, summary, link and
  publisher; and the source page's text when it can be fetched. Either the script fetches and
  strips the page, or Claude's web fetch tool does; this is the builder's call. If the page can't
  be read, Claude writes a short brief from the feed summary only.
- Writing rules in the system prompt: original wording, never copied passages; only facts
  present in the source; no invented quotes, numbers or names; neutral news tone; length that
  fits the facts available (a short brief when the source is thin, up to ~600 words when it's
  rich); end with "Source: <publisher>" linking to the original.
- Stable system prompt first and per-story content after, so prompt caching can kick in.
- `stop_reason` is checked. A refusal or a max-token cutoff is logged and the story skipped.

### Database

The real schema, including migrations P2-002 (publishing requires a fresh approval) and P2-003
(7-day expiry), lives in the colleague's repo, which we don't have. Two cases:

Why the rules matter: the CMS app itself never blocks publishing. The Publishing page shows a
Publish button on every unpublished article, including `pending_review` ones, and
`transitionArticleStatus` doesn't check approvals. The database rule is the only thing that
keeps an unreviewed AI draft off the public sites. The public API also filters on
`expires_at > now()`, so the column must exist and be filled on publish, or nothing is ever
public.

**Decided (user): a new self-hosted Supabase on the Coolify server** (Coolify's one-click
Supabase service, free apart from the server). The colleague's project is not used. We own
the schema in this repo.

Running Supabase on Coolify:
- The Supabase API gateway needs its own public HTTPS domain (for example
  `supabase.<domain>`). The CMS's browser code talks to it directly, so that domain is
  `NEXT_PUBLIC_SUPABASE_URL`. The automation uses the same URL.
- Keys come from the Coolify service's variables: the anon key (`SERVICE_SUPABASEANON_KEY`)
  goes in `NEXT_PUBLIC_SUPABASE_ANON_KEY`, which every CMS Supabase client already accepts in
  place of a publishable key. The service role key goes in `SUPABASE_SERVICE_ROLE_KEY`.
- Migrations and seed run from Supabase Studio's SQL editor (served by the Coolify service), or
  with `psql`. The deploy checklist gives the exact order.
- No email service on day one. The first admin user is created in Studio as already confirmed,
  then made `super_admin`. Password-reset emails need SMTP settings on the Supabase service
  later.
- The storage bucket `article-images` is created by migration.
- Backups: turn on Coolify's scheduled backups for the Supabase Postgres.
- Server capacity: self-hosted Supabase runs about ten containers. Plan for roughly 2–4 GB of
  RAM for it on top of the CMS. Check before deploying.

The schema, as `supabase/migrations/` SQL:
  - the tables the CMS uses, with columns matching `src/lib/types.ts`, plus
    `articles.generation_meta jsonb`, `articles.expires_at timestamptz`,
    `articles.content_hash text`, and `approvals.content_hash` / `approvals.website_id`;
  - `automation_seen_items (website_id, source_url, outcome, seen_at)`, unique on
    `(website_id, source_url)`;
  - row-level security: active super admins can read and write everything; members follow
    `website_memberships` roles; anonymous users can read active websites, domains,
    categories, tags and only `published` articles where `published_at <= now()` and
    `expires_at > now()`; `automation_seen_items` has no anonymous access;
  - **content hash, not timestamps.** A trigger keeps `articles.content_hash` = hash of the
    fields a reviewer approves (title, slug, excerpt, content, website_id, category_id). When an
    approval is inserted, a trigger copies the article's current `content_hash` and
    `website_id` onto it. A rule based on `updated_at` would not work: the CMS sets
    `updated_at` when an editor approves and again when they publish, so every publish would
    be refused;
  - **publish guard** (trigger on `articles` when `status` becomes `published`): refused unless
    the latest approval is `approved`, has the same `content_hash` and `website_id` as the
    article now, and is at most 7 days old. The error message is readable, because the CMS
    shows it as a toast;
  - **expiry (user's decision: 5 days):** on first publish, `expires_at = published_at + 5
    days`; republishing never extends it. The CMS code that mirrors this (`VISIBILITY_DAYS` in
    `src/lib/review.ts`, the Review page wording, `tests/review.test.mjs`) changes from 7 to 5.
    The separate rule that an approval goes stale after 7 days stays as is;
  - **cleanup (user's reason for 5 days: storage):** a daily job (`npm run cleanup`, a second
    Coolify scheduled task at 03:00) deletes:
    - published articles whose `expires_at` has passed;
    - AI drafts (`generation_meta.created_by = 'backend'`) that weren't published and are
      more than 5 days old. Stale news isn't worth reviewing;
    - `automation_seen_items` rows older than 14 days. That's long enough to cover the 48-hour
      lookback, and the URL is still remembered after its article is deleted.
    Related rows (sources, tags, approvals, publishing logs) go with their article, using
    `on delete cascade`. It never deletes drafts written by people, and never deletes media
    library files;
  - a seed file: the five websites (slugs as in `README.md`; primary domains known so far:
    gulfsaasreview.com, saudifuturetech.com, with placeholders for the other three that
    can be edited in the CMS), a few starter categories per site, and steps to make the first
    user a `super_admin`.

### Connecting the sites (after the automation works)

Each site fetches published articles from the CMS public API:
`GET <CMS_URL>/api/public/articles?website=<slug>` and `/api/public/articles/<slug>?website=<slug>`.

- If the CMS can't be reached, the site falls back to its current content, so a CMS outage
  never blanks a site.
- Order (easiest first, the builder's call unless the user says otherwise): Gulf SaaS Review
  (reads one JSON file today), MENA Cyber Wire (live feeds today), Dubai Startups Daily
  (JSON-file server), Saudi Future Tech (own Postgres and admin), AI Watch MENA (repo
  `ValGrow-Labs/Ai_Watch_Mena`, not cloned locally yet).
- Each site keeps its own look. Only where its article list comes from changes.

### Hosting on Coolify

The CMS is one Coolify application built from this GitHub repo. Coolify facts below are from
its v4 docs (applications/operations/scheduled-tasks, applications/configuration/
environment-variables, applications/configuration/health-checks, framework-examples/nextjs).

- **Build pack: Dockerfile (our call).** The image must contain both the Next.js server and the
  automation script with its dependencies, and Coolify's HTTP health check needs `curl` or
  `wget` inside the image. A Dockerfile makes both explicit. Multi-stage build on
  `node:22-alpine` (busybox `wget` is included). The runtime image runs `next start` on port
  3000 and still contains the automation code and its production dependencies. If we use
  `output: "standalone"`, the automation must be bundled separately, because standalone output
  only ships what the Next.js server imports. Builder's call.
- **Ports Exposes:** `3000`. Coolify sets `HOST=0.0.0.0`, and the start command must bind to it.
- **Health check:** HTTP `GET /api/public/live`, a new route that returns 200 without touching
  the database. It lives under `/api/public` because the auth middleware lets that prefix
  through. We don't use the existing `/api/public/health` for this: it returns 503 when the
  database is unreachable, which would make Coolify think the CMS container is broken and
  block deploys.
- **Scheduled task:** command `npm run automation` (or the equivalent `node` command),
  schedule `0 */2 * * *`, timeout 1800 s. A run is several Claude calls of tens of seconds each,
  so the default 300 s is too short. The schedule uses the server's timezone. If no container
  is running, Coolify skips the run without failing. The task runs inside the CMS container,
  so it should see the container's runtime variables. Coolify's docs don't state this
  explicitly, so the first deploy must confirm it.
- **Environment variables in Coolify:**

| Name | Build time | Runtime | Used by |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | yes | CMS (baked into browser code) and automation |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (self-hosted Supabase's anon key) | yes | yes | CMS (baked into browser code) |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` | yes | yes | CMS |
| `SUPABASE_SERVICE_ROLE_KEY` | **no** | yes | automation only |
| `ANTHROPIC_API_KEY` | **no** | yes | automation only |

  `NEXT_PUBLIC_*` values are embedded at `next build`, so changing them needs a redeploy.
  The two secrets are runtime-only ("Not available during build"), so they never end up in
  image layers or the browser bundle. Locally, the same names go in `.env.local`, which is
  never committed. For Claude locally, `ant auth login` also works instead of a key.
- **Supabase Auth URLs:** the CMS's Coolify domain must be added to the Supabase project's
  Site URL and Redirect URLs (`/auth/callback`, `/auth/reset-password`). Otherwise login
  links and password resets break in production.
- **Deploy checklist** (written as `docs/deploy-coolify.md`): create the app from the repo,
  choose Dockerfile, set port and health check, add variables with the right build/runtime
  flags, deploy, add the scheduled task, run it once by hand from the terminal, confirm
  drafts appear on the Review page.
- **Supabase runs on the same Coolify server** (user's decision; see "Database"). Plain
  PostgreSQL alone isn't enough, because the CMS uses Supabase's login, file storage and REST
  layer.
- **Second scheduled task:** `npm run cleanup`, daily at `0 3 * * *`, timeout 300 s.

### Cost

Per draft: roughly 5–10k input tokens (prompt plus source page) and about 1.5k output tokens,
including thinking, on Opus 5.5 ($4 / $20 per million tokens). That's about $0.03–0.06 per
draft. At 3 drafts × 5 sites × 12 runs a day, the ceiling is about $11–22 per day. Stories
skipped as duplicates cost nothing. Lowering `maxDraftsPerRun` or the schedule cuts cost
directly.

## Testing

- Unit tests (`node --test`, like `tests/review.test.mjs`) for the pure parts: feed parsing,
  dedupe and title matching, slug generation, and turning Claude's output into an article row.
- A dry-run flag (`--dry-run`) that fetches feeds and calls Claude but prints instead of
  inserting. It's used to check prompt quality before the first real run.
- Container check before Coolify: build the Docker image locally, run it with the env vars,
  confirm `/api/public/live` returns 200, and run the automation inside the running container
  (`docker exec ... npm run automation -- --dry-run`). This is the same way Coolify's scheduled
  task will run it.
- End-to-end check on Coolify: one real scheduled-task run, then confirm the drafts appear on
  the Review page as "AI draft", approve and publish one, and see it on
  `/api/public/articles?website=<slug>`.

## Open product question (for the Sites phase)

Articles are public for 5 days and then deleted. Article URLs stop working after that, and a
site can go empty in a quiet week. Whether each site's CMS articles replace or sit alongside its
current content is decided before the Sites phase. Sitting alongside avoids empty sites.

## Left to the builder

- Exact feed list for the four sites other than MENA Cyber Wire.
- How the source page text is fetched (script vs Claude web fetch tool).
- Near-duplicate title matching method.
- File layout under `automation/` and how TypeScript is run (Node type stripping or `tsx`).
- Prompt wording within the rules above.
