# Deploying the Central CMS on Coolify

This puts three things on your Coolify server:

- **Supabase** (database, logins, image storage), as a Coolify one-click service.
- **The CMS**, a Coolify application built from this repo with its `Dockerfile`.
- **Two scheduled tasks** inside the CMS container: the news automation every 2 hours and a
  daily cleanup.

Do the steps in order. Wherever you see `<domain>`, put your own domain. The examples use
`cms.<domain>` for the CMS and `supabase.<domain>` for Supabase.

Never paste the service role key or the Anthropic key into a chat, a commit or a
`NEXT_PUBLIC_*` variable.

---

## 1. Check the server and create Supabase

1. In Coolify, open the server and check free memory. Self-hosted Supabase runs about ten
   containers. Plan for **2–4 GB of RAM** for it, on top of about 1 GB for the CMS.
2. **+ New → Service → Supabase.**
3. Give the Supabase API gateway (the **Kong** service) the domain `https://supabase.<domain>`.
   This is the address the CMS and the browser talk to.
4. Deploy the service and wait until every container is healthy.
5. Open the service's **Environment Variables** and copy these three values somewhere safe:

| What | Where to find it in the Supabase service | Goes into the CMS as |
|---|---|---|
| API URL | `https://supabase.<domain>` (the Kong domain from step 3) | `NEXT_PUBLIC_SUPABASE_URL` |
| Anon key | `SERVICE_SUPABASEANON_KEY` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Service role key (secret) | `SERVICE_SUPABASESERVICE_KEY` | `SUPABASE_SERVICE_ROLE_KEY` |

The Studio login (user and password) is in the same list, as `SERVICE_USER_ADMIN` and
`SERVICE_PASSWORD_ADMIN`.

## 2. Create the tables and the five websites

1. Open Supabase **Studio** (the link on the Supabase service) and go to the **SQL Editor**.
2. Run these files from this repo **one at a time, in this order**. Open each file, paste its
   whole content, and press **Run**:
   1. `supabase/migrations/20261211000001_core_schema.sql`
   2. `supabase/migrations/20261211000002_rls.sql`
   3. `supabase/migrations/20261211000003_publish_rules.sql`
   4. `supabase/migrations/20261211000004_automation.sql`
   5. `supabase/migrations/20261211000005_hardening.sql`
   6. `supabase/seed.sql`
3. Three websites have placeholder domains ending in `.example`. Put in the real domains
   (change the right-hand values):

```sql
update public.websites set primary_domain = 'your-ai-watch-mena-domain.com' where slug = 'ai-watch-mena';
update public.websites set primary_domain = 'your-dubai-startups-daily-domain.com' where slug = 'dubai-startups-daily';
update public.websites set primary_domain = 'your-mena-cyber-wire-domain.com' where slug = 'mena-cyberwire';
update public.website_domains d set domain = w.primary_domain
  from public.websites w
  where d.website_id = w.id and d.is_primary and d.domain like '%.example';
```

## 3. Turn on backups

In the Supabase service, open the **Postgres** database and turn on **Scheduled Backups**
(daily is enough). If you have S3-compatible storage, send the backups there, so they survive
the server.

## 4. Create the CMS application

1. **+ New → Application → your GitHub repo** (`ValGrow-Labs/Central-CMS`), branch `main`.
2. **Build Pack: Dockerfile.**
3. **Ports Exposes: `3000`.**
4. **Domain:** `https://cms.<domain>`.
5. **Health check:** enable it, type HTTP, method `GET`, path `/api/public/live`, port `3000`.
   That route only says the app is up. It doesn't touch the database, so a database problem
   never blocks a deploy. Database status is at `/api/public/health`. If the health check
   keeps failing while the app works, set the health check **Host** to `127.0.0.1`.

## 5. Add the environment variables

In the application's **Environment Variables**, add these. The build and runtime columns are
Coolify's two checkboxes for each variable.

| Name | Value | Build time | Runtime |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://supabase.<domain>` | ✅ | ✅ |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key from step 1 | ✅ | ✅ |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` | `article-images` | ✅ | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key from step 1 | ❌ | ✅ |
| `ANTHROPIC_API_KEY` | key from your Claude Console account (platform.claude.com → API keys) | ❌ | ✅ |

The two secrets must be **runtime only** ("Available at build time" off). That keeps them out of
the image and out of the browser code. The `NEXT_PUBLIC_*` values are built into the app, so if
you change one later, redeploy.

## 6. Deploy

Press **Deploy** and wait for the health check to turn green. Then open
`https://cms.<domain>/api/public/health`. It should show `"status":"Connected"` and
`"activeWebsites":5`.

## 7. Tell Supabase where the CMS lives

Login links and password resets only work for addresses Supabase knows. In the **Supabase
service's** environment variables:

- Set the auth site URL (`GOTRUE_SITE_URL`, or `SITE_URL` in some versions) to
  `https://cms.<domain>`.
- Add `https://cms.<domain>/auth/callback,https://cms.<domain>/auth/reset-password` to
  `ADDITIONAL_REDIRECT_URLS` (comma-separated).

Then restart the Supabase service.

Email isn't set up yet, so Supabase can't send password-reset emails. To turn that on later,
fill in the `SMTP_*` variables on the Supabase service.

## 8. Create your admin login

In the CMS application, open **Terminal**, pick the running container, and run:

```sh
npm run create-admin -- you@yourcompany.com 'a-strong-password' "Your Name"
```

It prints `Admin ready: you@yourcompany.com`. Log in at `https://cms.<domain>/login`.

## 9. Add the scheduled tasks

In the CMS application, open **Scheduled Tasks** and add two:

| Name | Command | Frequency | Timeout |
|---|---|---|---|
| News automation | `npm run automation` | `0 */2 * * *` | `1800` |
| Cleanup | `npm run cleanup` | `0 3 * * *` | `300` |

The times use the server's timezone. The automation only creates drafts waiting for review.
Nothing reaches the websites until someone approves and publishes it in the CMS.

## 10. Try the automation by hand

In the CMS **Terminal**:

```sh
npm run automation -- --check-feeds
```

This lists every feed with its number of stories. It doesn't call Claude and doesn't save
anything. The first line, `.env.local not found. Continuing without it.`, is normal on the
server: the settings come from Coolify instead. If a feed shows `ERROR`, it can't be
reached from this server. Replace it in `automation/config/sources.ts`, or leave it if the
site still has other working feeds. Then:

```sh
npm run automation -- --dry-run --site=gulf-saas-review
```

This calls Claude and prints the drafts without saving them. It costs a few cents. If the
drafts look right, do a real run:

```sh
npm run automation
```

It ends with one line per site, for example
`gulf-saas-review: fetched 154, not new 70, drafted 3, off topic 1, too thin 0, failed 0`.

If a scheduled run finds another run still going, it prints
`Another run is in progress; exiting.` That's expected.

## 11. Check the Review page

Open `https://cms.<domain>/review`. The new drafts show as **AI draft (claude-opus-5-5)**,
each with a link to its source. Approve one, publish it, and check that it appears at:

```
https://cms.<domain>/api/public/articles?website=gulf-saas-review
```

Published articles stay public for **5 days**. The daily cleanup then deletes them, together
with AI drafts that nobody reviewed within 5 days.

## 12. Connect the five websites

Each website shows the CMS's published articles next to its own once it knows where the CMS is.
Each site's repo has this change on its `cms-articles` branch; merge that into the branch the site
deploys from first.

| Website | Repo | Where CMS articles appear |
|---|---|---|
| AI Watch MENA | `ValGrow-Labs/Ai_Watch_Mena` | home "Latest", `/news`, `/news/<slug>`, sitemap |
| Dubai Startups Daily | `ValGrow-Labs/DUBAI_STARTUPS_DAILY` | all public lists, `/article/<slug>` (not in the site's admin) |
| Gulf SaaS Review | `ValGrow-Labs/Gulf_Saas_Review` | home, `/news`, `/news/<slug>` (not in the site's admin) |
| MENA Cyber Wire | `ValGrow-Labs/MENA-cyber-wire` | every news list, `/article/cms-<slug>` |
| Saudi Future Tech | `ValGrow-Labs/saudifuturetech` | home "Latest", `/latest`, `/insights`, sections, `/article/<slug>`, sitemap |

For each website, add one **runtime** environment variable and redeploy:

```
CENTRAL_CMS_URL=https://cms.<domain>
```

Without it the website works exactly as before. If the CMS is down, the website keeps showing
what it last fetched for up to an hour, and its pages never wait more than 3 seconds for the CMS.
New CMS articles appear within about a minute; expired ones disappear the same way.

Check it: open the website's article list and look for the article you published in step 11.

---

## Day-to-day

- **Change the news sources:** edit `automation/config/sources.ts`, push, and redeploy. Check
  them with `npm run automation -- --check-feeds`.
- **Run one site now:** `npm run automation -- --site=<slug>` in the Terminal.
- **Logs:** each scheduled run's output is in **Scheduled Tasks → the task → Executions**.
