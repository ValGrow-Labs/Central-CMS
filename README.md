# Central CMS Dashboard

Centralized Next.js + TypeScript + Tailwind CSS content management dashboard backed by Supabase (PostgreSQL, Auth, Storage, and Row Level Security) for managing content across five websites:

1. AI Watch MENA (`ai-watch-mena`)
2. Dubai Startups Daily (`dubai-startups-daily`)
3. Gulf SaaS Review (`gulf-saas-review`)
4. MENA Cyber Wire (`mena-cyberwire`)
5. Saudi Future Tech (`saudi-future-tech`)

## Local setup

Needs Node 22.18 or newer and Docker Desktop (for the local Supabase stack).

```bash
npm install
npm run db:start                     # local Supabase: tables, rules and the 5 websites
npx supabase status -o env           # prints the local URL and keys
```

Copy `.env.example` to `.env.local` and fill it in from `supabase status`:

| Variable | Local value | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` (`http://127.0.0.1:54321`) | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `ANON_KEY` | no |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` | `article-images` | no |
| `SUPABASE_SERVICE_ROLE_KEY` | `SERVICE_ROLE_KEY` | **yes**, automation and scripts only |
| `ANTHROPIC_API_KEY` | your Claude Console API key | **yes**, automation only |

Never put the two secrets in a `NEXT_PUBLIC_*` variable, client code or a commit.

```bash
npm run create-admin -- <email> '<password>'                  # again after every db:reset
npm run dev                                                    # http://localhost:3000
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | The CMS |
| `npm test` | Unit tests (review rules, feeds, dedupe, drafts) |
| `npm run test:db` | Database tests against the local Supabase stack |
| `npm run typecheck` / `lint` | Checks |
| `npm run db:start` / `db:stop` / `db:reset` | Local Supabase (`db:reset` rebuilds it from `supabase/`) |
| `npm run create-admin -- <email> <password> [name]` | Creates or updates a super admin login |
| `npm run automation` | One news automation run (see below) |
| `npm run cleanup` | Deletes expired articles, stale AI drafts and old automation memory |

## News automation

Every 2 hours (a Coolify scheduled task), `npm run automation` does this for each website:

1. Reads its news feeds (`automation/config/sources.ts`).
2. Skips stories it has seen before and repeats of the same story.
3. Has Claude (`claude-opus-5-5`) write a short original article that credits the source.
4. Saves it as **pending review** and marked as an AI draft.

Nothing is published automatically. An editor approves the draft on the Review page, then
publishes it. The database refuses to publish anything without a current approval. Published
articles stay public for 5 days, and the daily `npm run cleanup` deletes them after that.

| Option | Effect |
|---|---|
| `--check-feeds` | Only checks that every feed works. No Claude, no writes. |
| `--dry-run` | Calls Claude and prints the drafts. Saves nothing. |
| `--site=<slug>` | One website only |

Database schema, rules and seed data are in `supabase/` (migrations run in file-name order).

## The five websites

Each website reads published articles from this CMS's public API and shows them next to its own,
using its own design. They all copy the same tested client, [site-client/cms-client.ts](site-client/cms-client.ts):
copy it again into each site when it changes. Design: [docs/superpowers/specs/2026-12-11-sites-cms-integration-design.md](docs/superpowers/specs/2026-12-11-sites-cms-integration-design.md).

## Deploying

See [docs/deploy-coolify.md](docs/deploy-coolify.md): Supabase and the CMS on Coolify, the
environment variables, and the two scheduled tasks.

## Public API Endpoints (Published Content Only)

- `GET /api/public/articles?website=<slug-or-domain-or-id>&category=<slug>&limit=20&offset=0`
- `GET /api/public/articles/<slug>?website=<slug-or-domain-or-id>`
- `GET /api/public/categories?website=<slug-or-domain-or-id>`
- `GET /api/public/sitemap?website=<slug-or-domain-or-id>`

## Admin API Endpoints (Authenticated + Role/Membership Authorized)

- `GET, POST /api/admin/articles`
- `GET, PATCH, DELETE /api/admin/articles/<id>`
- `GET, POST /api/admin/categories`
- `GET /api/admin/websites`
