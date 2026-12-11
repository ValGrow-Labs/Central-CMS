# News automation: decisions and open items

Record of the build on branch `news-automation` (11 Dec 2026): every decision made where the plan was silent or wrong, the final review's outcome, and the minor items deliberately left for later. Each decision ends with what it costs if it turns out wrong.

## Decisions during the build

- **Task 1:** test:db uses glob "tests/db/*.test.mjs" + --test-concurrency=1 (plan said `node --test tests/db/`) — Node 22 rejects a directory arg; DB test files share one database and cleanup deletes globally, so they run serially — cost if wrong: slower DB suite only.
- **Task 1:** Supabase CLI 3.6 writes supabase/config.jsonc, not config.toml as the plan says — kept the CLI default — cost if wrong: none (file name only).
- **Task 2:** added a storage test (super admin can upload, anon cannot) not named in the plan — plan defines storage policies but no test exercised them — cost if wrong: none.
- **Task 3:** plan step 6 (click through the CMS UI) replaced by HTTP checks — /login 200, /api/public/health Connected (5 sites), public API lists an approval-published article, / redirects to login — plus the DB test "CMS flow works" that replays transitionArticleStatus calls in a real super-admin session; no browser tool here — cost if wrong: a UI-only bug (e.g. toast wording) surfaces when the user first clicks through.
- **Task 3:** added test "inserting a new article directly as published is refused" — createArticle accepts status published — cost if wrong: none.
- **Task 4:** added tests "keeps published articles still inside their 5 days" and "npm run cleanup prints the counts" — protect the boundary and the scheduled-task command — cost if wrong: none.
- **Task 5:** feeds are publisher RSS only (Wamda, TechCrunch MENA, TahawulTech, Intelligent CIO ME, Security MEA, AGBI, Arabian Business, The National + 5 global cyber feeds), no Google News — live check showed GN items carry only a headline (would all be too_thin); MENAbytes/Gulf Business/Zawya/Arab News/Khaleej/Gulf News blocked or dead — cost if wrong: thinner coverage until feeds are added.
- **Task 5:** added SiteConfig.keywords + FeedSource.broad (keyword prefilter for general-news feeds, applied in Task 6) — broad feeds (100-200 items) would otherwise spend the 6-candidate Claude budget on off-topic stories — cost if wrong: a relevant story without any keyword is skipped.
- **Task 6:** keyword prefilter implemented as filterBroadItems(items, broadFeedNames, keywords) — whole-word, case-insensitive, title+summary, only for items from broad feeds; a broad feed with no keywords passes nothing — cost if wrong: broad feeds yield fewer drafts than expected (tune keywords in sources.ts).
- **Task 6:** tsconfig target set to ES2022 (was unset = ES5) — Set/URLSearchParams iteration and the regex u flag failed typecheck; noEmit + Next uses SWC, so it only affects type checking — cost if wrong: none at runtime; a Next build warning at worst (checked in Task 10 build).
- **Task 7:** added tests beyond the brief — exact safe-link output, non-http source URL credited without a link, and the Claude request shape (fake client, no spend) — cost if wrong: none (extra coverage).
- **Task 7:** interpretResponse throws on non-JSON, wrong shape, empty title/excerpt/content or an unexpected stop_reason (DraftResult has no failure kind); run.ts records those as seen outcome 'failed'. model_context_window_exceeded maps to 'truncated' — cost if wrong: a bad response is retried never (seen item) rather than twice.
- **Task 7:** source text keeps paragraph breaks (paragraphs of <article>/<main>/<body> joined by blank lines when ≥200 chars, else the region's flattened text) instead of fully collapsed whitespace — gives Claude structure; still capped at 30000 — cost if wrong: none for correctness.
- **Task 7:** no prompt cache_control — the system prompt is far below the minimum cacheable size, so it would never cache; prompt kept stable anyway — cost if wrong: none at current size.
- **Task 8:** runAutomation deps gain optional `sources` (defaults to SITE_SOURCES) and loadSiteContexts takes the sources map instead of slugs — tests need their own feeds without touching the real config — cost if wrong: none (signature superset).
- **Task 8:** dry run and --check-feeds take no lock (lock row is a write; dry run must write nothing) — cost if wrong: a dry run may overlap a real run; harmless since it writes nothing.
- **Task 8:** refusals and cut-off answers count in `failed` (SiteSummary has no separate field) and are remembered with their own seen outcome — cost if wrong: a site whose only candidates were refused shows as failed for that run.
- **Task 8:** recent-title dedupe covers the last 5 days (the public window) and includes the source headlines of saved drafts, not only Claude's rewritten titles — catches the same story arriving from a second publisher — cost if wrong: an occasional distinct story with a near-identical headline is skipped.
- **Task 8:** all reads page through results 1000 rows at a time (API row cap) — seen items can pass 1000 per site within 14 days — cost if wrong: none.
- **Task 8:** added tests "thin stories are skipped without calling the writer" and "every feed failing marks the run as failed" — cover the exit-code rule and too_thin path — cost if wrong: none.
- **Task 8:** scripts run node with --disable-warning=MODULE_TYPELESS_PACKAGE_JSON — adding "type":"module" to package.json could change how Next config files load; the flag only hides a harmless notice — cost if wrong: none.
- **Task 8:** --check-feeds result: all 22 feeds work, every site ≥3 working feeds; no feed replaced. MENA Cyber Wire's global feeds (The Hacker News, BleepingComputer, The Record, SecurityWeek, Dark Reading) match the region keywords almost never, so that site mostly drafts from Security MEA — kept as designed (region filter); flag to user — cost if wrong: MENA Cyber Wire gets few drafts; fix is removing `broad: true` from those feeds in sources.ts.
- **Task 9:** deferred — ANTHROPIC_API_KEY is not in .env.local (the user adds it; never pasted into chat). Task 10 runs first; Task 9's live check runs when the key is present — cost if wrong: prompt tuning happens after the Coolify files are written (no dependency between them).
- **Task 10:** Dockerfile CMD is `npx next start -p ${PORT:-3000}` with no -H — with `-H 0.0.0.0` Next listened on IPv4 only and busybox `wget localhost` (how Coolify's health check runs) hit ::1 and was refused; without a host Node listens on IPv4+IPv6 (verified: localhost, 127.0.0.1 and host all 200). Checklist also says to set the health check Host to 127.0.0.1 if it still fails — cost if wrong: a server with IPv6 fully disabled may need that Host setting.
- **Task 10:** the runtime image re-declares the three public NEXT_PUBLIC_* build args as ENV — the automation scripts read NEXT_PUBLIC_SUPABASE_URL at runtime, outside Next's build-time inlining — cost if wrong: none (public values; secrets still never ARG/ENV, image history scan 0 matches).
- **Task 10:** added empty public/.gitkeep so the Dockerfile's `COPY public` always has a source — cost if wrong: none.
- **Task 10:** in-container check used --check-feeds and `npm run cleanup` instead of the Claude dry run (no ANTHROPIC_API_KEY yet; Claude dry run moves to Task 9) and port 3101 (3100 held by my dev server at the time) — cost if wrong: the Claude call inside the container is first exercised at Task 9 / deploy step 10.
- **Task 10:** TahawulTech feed times out from inside Docker Desktop on this machine only (host IPv4 and IPv6 both 200) — a local network quirk, not code; checklist step 10 tells the deployer what to do if a feed shows ERROR on the server — cost if wrong: one of gulf-saas-review/ai-watch-mena's four feeds is lost on the server.
- **Task 10:** unit test for the live route (tests/live-route.test.mjs) and `npm test` now globs tests/*.test.mjs — cost if wrong: none.
- **Task 9:** key line in .env.local had a space after "=" — removed that space only (file stays gitignored; key never printed) — cost if wrong: none.
- **Task 9:** prompt tuned after the first dry run (PROMPT_VERSION 2026-12-11.2): no mention of the feed/summary/page text or what the source omits; attribute to the publisher or person by name; no general company/person background — the first drafts said "According to the publisher's summary…" — cost if wrong: none; drafts are still reviewed by a person.
- **Task 9:** slugify now cuts at the last whole word within 80 chars (was mid-word, e.g. "…in-the-mid"); dry-run log shows the chosen category — cost if wrong: none.
- **Task 9:** Arabian Business (pages 403, short summaries) and Dark Reading (pages blocked) removed from sources; The National added (broad) to dubai-startups-daily and saudi-future-tech — every story from the removed feeds was too thin and they crowded out usable feeds — cost if wrong: fewer general-business stories considered.
- **Task 9:** the per-site cap now counts Claude calls (≤ 2 × maxDraftsPerRun, the spec's cost intent) instead of stories considered; stories looked at are capped at 6 × maxDraftsPerRun, so thin stories no longer use up the budget (Saudi Future Tech drafted 0 with 6 thin) — cost if wrong: up to 18 page fetches per site per run.
- **Task 9:** summary label "already seen" renamed "not new" (it also counts stories older than the lookback) — cost if wrong: none.

## Live check (Task 9)

- dry run 3/3 drafts; real run exit 0 (8 drafts, 0 failed); a Claude draft was refused publishing before approval, then approved, published, and served by /api/public/articles with its source link; second run drafted only new stories, 0 sources drafted twice per site.

## Final review

- fresh reviewer (most capable model) on 85be802..8bbe820 — verdict "with fixes": 1 Critical, 3 Important, 15 Minor. Re-graded by effect: agree with all grades.
- **Fixed:** C1 (Claude/database errors permanently discarded stories; missing/invalid key exited 0) — classifyFailure: 4xx except 408/409/429 and CredentialsError stop the whole run (exit 1, nothing remembered, lock released); 429/5xx/network/database errors are not remembered (retried next run); only unusable model output (DraftOutputError) is remembered as 'failed'; run fails when a site failed and no site drafted or judged a story (too-thin no longer counts) — tests "a temporary Claude error leaves the story for the next run", "an invalid Claude key stops the run…", "a missing Claude key stops the run…", "too-thin stories and quiet sites don't hide a failure" RED→GREEN, suite unit 43/43, db 46/46.
- **Fixed:** I1 (client-chosen reviewed_at; public window could be restarted) — migration 0005: reviewed_at forced to now() unless service role/SQL editor; published_at/expires_at can only stay or move earlier once set — tests "a reviewer can't date an approval in the future", "a live article's public window can't be moved later" RED→GREEN, suite 46/46.
- **Fixed:** I2 (cross-site tags/logs via client website_id) — policies use article_website_id(article_id); tag must belong to the article's site; logs must match the article's site — test "a site member can't tag another site's article" RED→GREEN, suite 46/46.
- **Fixed:** I3 (media delete left the file public) — SELECT policy on article-images objects for site staff — test "deleting an image in the CMS removes the file" RED→GREEN (before: remove() returned ok, file stayed), suite 46/46.

## Calls on what the reviewer set aside or disagreed with

- reviewer set aside fetching/rewriting publisher pages (copyright, robots, terms) — stands: the design approved original rewrites with a credited link and forbids copying; checking each publisher's terms is a business call for the owner — cost if wrong: a publisher objects; remove its feed in sources.ts.
- reviewer set aside 5-day deletion of human-written published articles and dead URLs — stands: the owner chose 5 days for storage; it is the open product question for the Sites phase — cost if wrong: old links 404 after 5 days.
- reviewer set aside draft volume/cost (up to ~180 drafts a day at 3 per site every 2 h) — stands: spec defaults; maxDraftsPerRun in sources.ts tunes it — cost if wrong: reviewers face a long queue; unreviewed drafts are deleted after 5 days.
- reviewer set aside that image/SEO/author fields aren't in the content hash — stands: the spec lists the hashed fields; those can change on a live article without re-approval — cost if wrong: an editor can change a live article's image or SEO text unreviewed.
- reviewer set aside that an approval binds to the database content at approval time, not what the reviewer saw — stands: spec mechanism; the window is the seconds between loading and approving — cost if wrong: a concurrent edit gets approved.
- reviewer set aside existing CMS behaviour (Publish button on unapproved articles, create-as-published refused, staleness hint, scheduled never auto-publishes, public cache headers) — stands: outside this branch; the database refuses unapproved publishing with a readable reason — cost if wrong: users click Publish and see a refusal message.
- reviewer set aside Coolify specifics it couldn't check (Studio SQL role, auth variable names, scheduled tasks seeing runtime variables) — stands: the checklist's deploy steps 6, 7 and 10 confirm each on the real server — cost if wrong: a checklist step needs a different variable name.
- reviewer disagreed with Task 3's HTTP checks instead of a UI click-through — partly stands: no browser tool here; Task 9 exercised the review/approve/publish calls the CMS makes against a real Claude draft; a human click-through (incl. media delete, now fixed in the database) is still owed at deploy step 11 — cost if wrong: a UI-only bug surfaces at deploy.
- reviewer partly disagreed with MENA Cyber Wire's region-only filter on global feeds — open for the owner: as built that site drafted 0 in both live runs; one-line change in sources.ts — cost if wrong: MENA Cyber Wire stays nearly empty.

## After the merge (owner said "do the best", 11 Dec)

- **MENA Cyber Wire covers global cyber news.** All five of its feeds are security-only, so none uses the region keyword filter any more; the topic now covers regional news plus major global threats, breaches, ransomware and law-enforcement actions that matter to organisations in the region, and excludes sponsored or vendor-promotional pieces. Live dry run: 3 drafts, the Pentera vendor piece turned down — cost if wrong: more global stories in the review queue; the reviewer rejects the ones that don't fit.
- **Claude checks each story against what the site already covered.** Each request lists up to 40 of the site's headlines from the last 5 days, newest first, plus drafts made earlier in the same run, in a fenced `<covered_headlines>` block. Claude returns `already_covered`, and such stories count as "not new" and aren't sent again. Prompt version 2026-12-11.3. Found because the GitHub breach story was drafted twice from two outlets whose headlines differed too much for the title check; the live dry run then caught it — cost: about 1,000 extra input tokens per Claude call; if Claude misjudges, a story is skipped or a duplicate reaches the review queue.
- Already-covered stories are stored in the seen table with outcome `off_topic` — the table only needs to know the story was judged, and this avoids a schema change — cost if wrong: seen-table counts mix the two reasons.

## Deferred minor items

- a run with zero active configured sites exits 0.
- release_automation_lock has no owner token; a manual run over 30 min can overlap a scheduled one.
- Claude client uses SDK defaults (10 min timeout, 2 retries); one hung call can pass the 1800 s task timeout.
- feed parser accepts javascript:/relative <link> values as candidates (harmless downstream) and ignores plain-text <guid> permalinks.
- source fencing replaces only lowercase "source_item", so "</SOURCE_ITEM>" passes through.
- Dockerfile CMD runs via sh -c without exec, so SIGTERM isn't forwarded (stops wait for the kill timeout).
- page and feed fetches have no response size cap and no private-address guard.
- article_website_id is callable by anon via RPC and reveals which site an article id belongs to.
- article-images bucket has no MIME type or size limits.
- deploy checklist doesn't say to disable public signups on the Supabase service, or note reliance on Supabase's default table grants.
- undated feed items never age out and can be re-drafted after the 14-day memory expires.
- no check that the article body is non-empty after sanitizing; a story can count as both drafted and failed if recording "drafted" fails after the insert.
- create-admin on an existing email silently resets the password and promotes the user.
- stale "7-day" comments in src/lib/review.ts:26,34, src/app/api/admin/articles/[id]/route.ts:30 and the spec's flow diagram.
- test gaps — malformed XML, editor-approving negative, storage delete by members, future-dated approvals via the CMS path.
