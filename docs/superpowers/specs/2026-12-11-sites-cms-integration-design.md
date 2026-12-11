# The five websites show Central CMS articles: design

Date: 11 Dec 2026. The owner asked for "the best" approach and left the details to us.

## Intent

The automation drafts articles, editors approve them on the CMS Review page, and the CMS publishes them for 5 days. This phase makes those published articles appear on the five websites, alongside each site's own content.

**Why alongside, and not a full switch:** CMS articles are deleted after 5 days. A site that showed only CMS articles would be nearly empty in a quiet week, and its links would break. Each site keeps its current content and storage, and CMS articles are added to its lists and pages.

## Goals, non-goals, anti-goals

- **Goals:**
  - CMS articles appear in each site's main lists (home page latest, news listing) newest first.
  - Each has a readable article page on the site, styled like the site's own articles.
  - The site works exactly as today when the CMS address isn't set or the CMS is down.
- **Non-goals:**
  - Editing CMS articles in a site's own admin.
  - Moving existing site content into the CMS.
  - Images, comments or upvotes for CMS articles.
- **Anti-goals:** each of these means the work failed, even if it technically works.
  - A page waits more than about 3 seconds because the CMS is slow.
  - CMS HTML is put into a page as HTML.
  - CMS articles show up in a site's own admin, where edit or delete would fail.
  - A new npm dependency is added.
  - Existing content or the site's design changes.

## Approaches considered

1. **The sites read the CMS's public API from their server code, with a short cache. Chosen.** One read path per site. It is fresh within a minute, works with every site's stack, and keeps working when the CMS is down.
2. **The CMS pushes articles into each site's storage. Rejected.** It needs five different write paths (JSON files, Prisma, a Node server). The file-based sites would need a redeploy per article, and deleting after 5 days would need five deletion paths.
3. **Visitors' browsers call the CMS directly. Rejected.** Search engines would miss the articles, readers would depend on the CMS being up, and CORS and CSP rules would need changing.

**For article bodies,** we turn the HTML into plain data and render it with React, instead of cleaning the HTML with a sanitizer library and injecting it.
- **What this gains:** no dependency, nothing to inject (React escapes all text), and the article looks native.
- **What it costs:** tables, images and embeds inside a body are dropped. The automation never produces them, and a person editing in the CMS rarely would.

## Shared parts

1. **Client.**
   - Copy [site-client/cms-client.ts](../../../site-client/cms-client.ts) from this repo into the site unchanged, somewhere only server code imports it. It is tested here (`tests/site-client.test.mjs`).
   - For a plain-JavaScript site, generate a `.js` copy with `node -e` and `node:module`'s `stripTypeScriptTypes`, and note the source and date at the top.
   - The client gives `createCmsClient({ baseUrl, site, fetchInit })` with `listArticles(limit)` and `getArticle(slug)`. It never throws, times out after 3 s, caches for 60 s, serves the last good result for an hour when the CMS fails, waits 30 s after a failure before asking again, and shares one request between callers asking at the same moment. It also provides `htmlToBlocks`, `blocksToText` and `inlinesToText`.
2. **Configuration.**
   - `CENTRAL_CMS_URL` is a server-only environment variable, for example `https://cms.example.com`. Unset means off, and the site behaves as today. Never give it a `NEXT_PUBLIC_`/`VITE_` name.
   - The site's CMS slug is a constant in code (see the table below).
   - Document the variable in `.env.example` (create the file if missing) and in the README.
3. **Adapter.**
   - One small server-side module per site creates the client. Next.js sites pass `fetchInit: { next: { revalidate: 60 } }`.
   - It maps a `CmsArticle` to the site's own article type with sensible defaults, and exports the site's equivalents of `getCmsArticles()` and `getCmsArticle(slug)`.
   - It is a separate file with no `@/` imports and no framework imports, so `node --test` can load it. Keep framework glue elsewhere.
4. **Merging.**
   - Lists contain the site's articles plus the CMS articles, newest first.
   - When a slug exists in both, the site's own article wins and the CMS one is dropped.
   - CMS items are identifiable, for example by an id of `cms-<uuid>` or a flag.
   - Public pages only: the site's admin keeps reading its own store.
5. **Article page.**
   - A CMS article is served at the site's existing article address pattern. The lookup tries the site's own articles first, then the CMS.
   - The canonical link is the site's own URL for the page, not the CMS's `canonical_url`.
   - A slug found in neither place gives the site's normal 404.
   - Any page showing CMS content regenerates at least every 60 seconds (ISR `revalidate = 60`) or is rendered per request.
6. **Body rendering.**
   - Render `blocks` with React elements: `p`, `h2`, `h3`, `blockquote`, `ul`/`ol`/`li`, `strong`, `em`, `a`.
   - Links get `rel="nofollow noopener noreferrer"` and `target="_blank"`.
   - Use the site's existing article-body styles.
   - Never use `dangerouslySetInnerHTML` or `innerHTML` for CMS content.
7. **Images.**
   - CMS articles usually have no image, so use the site's existing placeholder or no-image layout.
   - When `imageUrl` is set but the site restricts image hosts (next/image `remotePatterns`, CSP `img-src`), use it only if the host is allowed. Otherwise use the fallback.
   - An optional build-time `CENTRAL_CMS_MEDIA_ORIGIN` may add the CMS media host to those lists. With it unset, the existing config must be byte-for-byte unchanged.
8. **Categories.** Each site maps CMS category slugs to its own categories, with a default for anything unmapped (see the table below).
9. **Sitemap.** If the site has one, CMS articles are included.
10. **Tests.**
    - Add `tests/cms.test.mjs` (node:test) covering the adapter: field mapping and defaults, category mapping, the merge (order, the site's article wins on a clash, off when unset), and block rendering helpers if they are pure functions.
    - Add a `test` script that runs exactly that file.
11. **Verification.** A site is done when all of these hold:
    - Its build passes.
    - With `CENTRAL_CMS_URL=http://localhost:3100`, its home and list pages include the CMS articles and their article pages render.
    - With the variable unset, the pages are as before.
    - With an unreachable address (`http://127.0.0.1:9`), pages still load quickly.

## Per site

| Site (CMS slug) | Repo | Article address | CMS categories → site |
|---|---|---|---|
| AI Watch MENA (`ai-watch-mena`) | `C:\Users\pc\Ai_Watch_Mena` (Next 14) | `/news/<slug>` | ai-in-business, generative-ai, policy-regulation → nearest `NewsCategory` |
| Dubai Startups Daily (`dubai-startups-daily`) | `C:\Users\pc\DUBAI_STARTUPS_DAILY` (Vite + Express) | `/article/<slug>` | ecosystem, funding, launches → nearest of its 6 categories |
| Gulf SaaS Review (`gulf-saas-review`) | `C:\Users\pc\Gulf_Saas_Review` (Next 16) | `/news/<slug>` (`/articles` is taken) | enterprise-software, funding-deals, product-launches → nearest of its 6 sections |
| MENA Cyber Wire (`mena-cyberwire`) | `C:\Users\pc\MENA-cyber-wire` (Next 14) | `/article/<id>` with id `cms-<slug>` | threats-incidents, vulnerabilities, policy-compliance → nearest `NewsCategory` |
| Saudi Future Tech (`saudi-future-tech`) | `C:\Users\pc\saudifuturetech` (Next 15 + Prisma) | `/article/<slug>` | ai-deep-tech, startups-investment, vision-2030 → its categories |

### What the scouts found

- **AI Watch MENA:**
  - Its 12 articles are hardcoded (`src/data/articles.ts`) and every page is static.
  - The `/news` page and `LatestNewsSection` are client components that import the data directly, so the server must pass the merged list to them as props.
  - `content` is `string[]`, so the article page needs a branch that renders `blocks`.
  - There is no test or typecheck script and no ESLint config (`next lint` would prompt, so don't run it).
- **Dubai Startups Daily:**
  - The SPA reads one in-memory `ARTICLES` array that `ContentProvider` fills from `/api/articles`.
  - The admin uses the same endpoint, so CMS items need separate server routes (`/api/cms/articles`, `/api/cms/articles/:slug`) and must stay out of the admin.
  - CMS articles need safe defaults for the fields that crash when missing: an unknown category (`cat.slug`), `formatDate` expecting `YYYY-MM-DD`, and `authorRole.toLowerCase()`.
- **Gulf SaaS Review:**
  - Public reads go through `src/lib/news-store.ts` (`getPublishedStories`, `getNewsFeed`, `getStoryBySlug`), and the admin writes through the same file. Merge only into the public readers.
  - Every image uses `next/image` with no remote hosts allowed.
  - `/news` crashes when the feed is empty (`leadStory.id`); fix that.
  - Its `lint` script doesn't work on Next 16; use `npx tsc --noEmit`.
  - `package-lock.json` has an uncommitted change that isn't ours. Leave it alone and commit only our own files.
- **MENA Cyber Wire:**
  - Every page is a client component reading `/api/news`. Merge CMS items in that route, outside the 10-minute feed cache.
  - Map them to `NewsArticle` with defaults (`region` "MENA General", a sensible `severity` and `verificationStatus`, 0 upvotes and comments, and `sourceName`/`sourceUrl` from the article's `source`).
  - The `/article/[id]` page renders `blocks` for CMS items.
- **Saudi Future Tech:**
  - Loaders in `src/lib/data/articles.ts` read Prisma and fall back to sample data on any database error, and pages use ISR 60.
  - `ArticleDetail` needs an author object and a category with a colour.
  - The body renders from `sections`, so the page needs a branch that renders `blocks`.
  - `tests/phase7.test.ts` checks the CSP string, so the CSP must stay unchanged unless `CENTRAL_CMS_MEDIA_ORIGIN` is set.
  - There is no local database. Verify against the sample-data fallback.

## Left to the builder

The exact defaults for fields the CMS doesn't have, where CMS articles appear within each page's layout, and the visual treatment of the source credit all follow the site's existing patterns.
