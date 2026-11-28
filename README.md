# Central CMS Dashboard

Centralized Next.js + TypeScript + Tailwind CSS content management dashboard backed by Supabase (PostgreSQL, Auth, Storage, and Row Level Security) for managing content across five websites:

1. AI Watch MENA (`ai-watch-mena`)
2. Dubai Startups Daily (`dubai-startups-daily`)
3. Gulf SaaS Review (`gulf-saas-review`)
4. MENA Cyber Wire (`mena-cyberwire`)
5. Saudi Future Tech (`saudi-future-tech`)

## Setup

1. Copy `.env.example` to `.env.local` and configure your Supabase project URL and publishable key (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=article-images`).
2. Never place `SUPABASE_SERVICE_ROLE_KEY` in any `NEXT_PUBLIC_*` variable or client code.
3. Install dependencies and start the app:

```bash
npm install
npm run dev
```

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
