// One automation run: for every site, read its feeds, pick new stories, have Claude draft
// them, and save the drafts for review. Nothing is published here.
//
//   npm run automation                    real run (needs ANTHROPIC_API_KEY)
//   npm run automation -- --dry-run       calls Claude, prints the drafts, writes nothing
//   npm run automation -- --site=<slug>   one site only
//   npm run automation -- --check-feeds   only checks that the feeds work (no Claude, no writes)
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";
import { SITE_SOURCES } from "./config/sources.ts";
import { buildArticleRow } from "./lib/article-row.ts";
import { createClaudeWriter } from "./lib/claude.ts";
import {
  acquireLock,
  createServiceClient,
  insertDraft,
  loadRecentTitles,
  loadSeenUrls,
  loadSiteContexts,
  loadTakenSlugs,
  recordSeen,
  releaseLock,
} from "./lib/db.ts";
import { filterBroadItems, selectCandidates } from "./lib/dedupe.ts";
import { fetchAllFeeds } from "./lib/feeds.ts";
import { uniqueSlug } from "./lib/slug.ts";
import { fetchSourceText, isTooThin } from "./lib/source-text.ts";
import type { DraftWriter, FeedItem, SeenOutcome, SiteConfig, SiteContext } from "./lib/types.ts";

export interface SiteSummary {
  slug: string;
  /** Items read from the site's feeds. */
  fetched: number;
  /** Items skipped as already seen, repeated, or older than the lookback window. */
  duplicates: number;
  offTopic: number;
  tooThin: number;
  drafted: number;
  /** Stories that could not be drafted (errors, refusals, cut-off answers), plus site-level errors. */
  failed: number;
  feedErrors: { feed: string; error: string }[];
}

export interface RunSummary {
  sites: SiteSummary[];
  allFailed: boolean;
  skippedLocked: boolean;
}

export interface RunDeps {
  db: SupabaseClient;
  writer: DraftWriter;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  log?: (line: string) => void;
  /** Feed configuration; defaults to automation/config/sources.ts. */
  sources?: Record<string, SiteConfig>;
}

export interface RunOptions {
  dryRun: boolean;
  onlySite?: string;
  checkFeeds?: boolean;
}

/** Recent headlines are compared over the 5-day public window. */
const RECENT_TITLE_HOURS = 5 * 24;
/** Claude calls per site per run: at most this many times maxDraftsPerRun. */
const CLAUDE_CALLS_PER_DRAFT = 2;
/** Stories looked at (page fetched) per site per run: at most this many times maxDraftsPerRun. */
const STORIES_CONSIDERED_PER_DRAFT = 6;

function emptySummary(slug: string): SiteSummary {
  return { slug, fetched: 0, duplicates: 0, offTopic: 0, tooThin: 0, drafted: 0, failed: 0, feedErrors: [] };
}

function siteFailed(s: SiteSummary, feedCount: number): boolean {
  const allFeedsDown = feedCount > 0 && s.feedErrors.length >= feedCount;
  return allFeedsDown || (s.failed > 0 && s.drafted + s.offTopic + s.tooThin === 0);
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function pickSources(all: Record<string, SiteConfig>, onlySite?: string): Record<string, SiteConfig> {
  if (!onlySite) return all;
  if (!all[onlySite]) throw new Error(`Unknown site: ${onlySite}. Known sites: ${Object.keys(all).join(", ")}`);
  return { [onlySite]: all[onlySite] };
}

async function checkFeeds(sources: Record<string, SiteConfig>, deps: RunDeps, log: (l: string) => void): Promise<SiteSummary[]> {
  return Promise.all(
    Object.entries(sources).map(async ([slug, config]) => {
      const { items, errors } = await fetchAllFeeds(config.feeds, { fetchImpl: deps.fetchImpl });
      const lines = [`${slug}:`];
      for (const feed of config.feeds) {
        const failure = errors.find((e) => e.feed === feed.name);
        const own = items.filter((i) => i.feedName === feed.name);
        if (failure) {
          lines.push(`  ${feed.name}: ERROR ${failure.error}`);
        } else if (feed.broad) {
          const matching = filterBroadItems(own, new Set([feed.name]), config.keywords).length;
          lines.push(`  ${feed.name}: ${own.length} items, ${matching} match keywords`);
        } else {
          lines.push(`  ${feed.name}: ${own.length} items`);
        }
      }
      log(lines.join("\n"));
      return { ...emptySummary(slug), fetched: items.length, feedErrors: errors };
    })
  );
}

async function runSite(
  site: SiteContext,
  config: SiteConfig,
  deps: RunDeps,
  opts: RunOptions,
  log: (l: string) => void
): Promise<SiteSummary> {
  const summary = emptySummary(site.slug);
  const now = deps.now ?? (() => new Date());
  const tag = `[${site.slug}]`;
  try {
    const { items, errors } = await fetchAllFeeds(config.feeds, { fetchImpl: deps.fetchImpl });
    summary.fetched = items.length;
    summary.feedErrors = errors;
    for (const e of errors) log(`${tag} feed ${e.feed} failed: ${e.error}`);

    const broad = new Set(config.feeds.filter((f) => f.broad).map((f) => f.name));
    const onTopic = filterBroadItems(items, broad, config.keywords);
    const [seenUrls, recentTitles, taken] = await Promise.all([
      loadSeenUrls(deps.db, site.websiteId),
      loadRecentTitles(deps.db, site.websiteId, new Date(now().getTime() - RECENT_TITLE_HOURS * 3_600_000)),
      loadTakenSlugs(deps.db, site.websiteId),
    ]);
    const fresh = selectCandidates(onTopic, {
      seenUrls,
      recentTitles,
      now: now(),
      lookbackHours: config.lookbackHours,
      limit: Number.POSITIVE_INFINITY,
    });
    summary.duplicates = onTopic.length - fresh.length;
    // Cost cap: Claude sees at most 2 × maxDraftsPerRun stories per site per run. Thin stories
    // cost only a page fetch, so they don't use that budget; the wider cap bounds the fetches.
    const claudeBudget = CLAUDE_CALLS_PER_DRAFT * config.maxDraftsPerRun;
    const candidates = fresh.slice(0, STORIES_CONSIDERED_PER_DRAFT * config.maxDraftsPerRun);
    let claudeCalls = 0;

    const markSeen = async (item: FeedItem, outcome: SeenOutcome) => {
      if (!opts.dryRun) await recordSeen(deps.db, site.websiteId, item.url, outcome);
    };

    for (const item of candidates) {
      if (summary.drafted >= config.maxDraftsPerRun || claudeCalls >= claudeBudget) break;
      try {
        const sourceText = await fetchSourceText(item.url, { fetchImpl: deps.fetchImpl });
        if (isTooThin(item, sourceText)) {
          summary.tooThin++;
          await markSeen(item, "too_thin");
          continue;
        }
        const input = { site, item, sourceText };
        claudeCalls++;
        const result = await deps.writer(input);
        if (result.kind === "off_topic") {
          summary.offTopic++;
          log(`${tag} off topic: ${item.title} (${result.reason})`);
          await markSeen(item, "off_topic");
          continue;
        }
        if (result.kind === "refused" || result.kind === "truncated") {
          summary.failed++;
          log(`${tag} ${result.kind}: ${item.title}${result.kind === "refused" ? ` (${result.detail})` : ""}`);
          await markSeen(item, result.kind);
          continue;
        }
        const slug = uniqueSlug(result.draft.title, taken, item.url);
        const row = buildArticleRow(input, result.draft, slug, result.model);
        if (opts.dryRun) {
          summary.drafted++;
          const category = site.categories.find((c) => c.id === row.category_id)?.slug ?? "none";
          log(`${tag} DRY RUN draft: ${row.title} (/${slug}), category ${category}, from ${item.url}\n${row.content}`);
          continue;
        }
        await insertDraft(deps.db, row, { url: item.url, title: item.title, publisher: item.publisher });
        taken.add(slug);
        summary.drafted++;
        log(`${tag} drafted: ${row.title}`);
        await markSeen(item, "drafted");
      } catch (err) {
        summary.failed++;
        log(`${tag} failed: ${item.title}: ${message(err)}`);
        await markSeen(item, "failed").catch((e) => log(`${tag} could not record ${item.url}: ${message(e)}`));
      }
    }
  } catch (err) {
    summary.failed++;
    log(`${tag} error: ${message(err)}`);
  }
  return summary;
}

export async function runAutomation(deps: RunDeps, opts: RunOptions): Promise<RunSummary> {
  const log = deps.log ?? ((line: string) => console.log(line));
  const sources = pickSources(deps.sources ?? SITE_SOURCES, opts.onlySite);
  const failedRun = (sites: SiteSummary[]) =>
    sites.length > 0 && sites.every((s) => siteFailed(s, sources[s.slug]?.feeds.length ?? 0));

  if (opts.checkFeeds) {
    const sites = await checkFeeds(sources, deps, log);
    return { sites, allFailed: failedRun(sites), skippedLocked: false };
  }

  // A dry run writes nothing, so it neither takes nor waits for the lock.
  const useLock = !opts.dryRun;
  if (useLock && !(await acquireLock(deps.db))) {
    log("Another run is in progress; exiting.");
    return { sites: [], allFailed: false, skippedLocked: true };
  }
  try {
    const contexts = await loadSiteContexts(deps.db, sources);
    for (const slug of Object.keys(sources)) {
      if (!contexts.some((c) => c.slug === slug)) log(`[${slug}] skipped: not an active website in the database`);
    }
    const sites = await Promise.all(contexts.map((site) => runSite(site, sources[site.slug], deps, opts, log)));
    return { sites, allFailed: failedRun(sites), skippedLocked: false };
  } finally {
    if (useLock) await releaseLock(deps.db);
  }
}

function formatSummary(s: SiteSummary): string {
  const parts = [
    `fetched ${s.fetched}`,
    `not new ${s.duplicates}`,
    `drafted ${s.drafted}`,
    `off topic ${s.offTopic}`,
    `too thin ${s.tooThin}`,
    `failed ${s.failed}`,
  ];
  if (s.feedErrors.length) parts.push(`feed errors ${s.feedErrors.length}`);
  return `${s.slug}: ${parts.join(", ")}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const known = (a: string) => a === "--dry-run" || a === "--check-feeds" || a.startsWith("--site=");
  const unknown = args.filter((a) => !known(a));
  if (unknown.length) {
    console.error(`Unknown option: ${unknown.join(" ")}. Use --dry-run, --check-feeds or --site=<slug>.`);
    process.exitCode = 2;
    return;
  }
  const opts: RunOptions = {
    dryRun: args.includes("--dry-run"),
    checkFeeds: args.includes("--check-feeds"),
    onlySite: args.find((a) => a.startsWith("--site="))?.slice("--site=".length),
  };
  const db = createServiceClient();
  // Only build the Claude client when a run will use it.
  const writer: DraftWriter = opts.checkFeeds
    ? async () => {
        throw new Error("not used when checking feeds");
      }
    : createClaudeWriter(new Anthropic());
  const started = Date.now();
  const summary = await runAutomation({ db, writer }, opts);
  if (!summary.skippedLocked && !opts.checkFeeds) {
    for (const site of summary.sites) console.log(formatSummary(site));
    console.log(`Run finished in ${Math.round((Date.now() - started) / 1000)} s${opts.dryRun ? " (dry run, nothing saved)" : ""}.`);
  }
  if (summary.allFailed) {
    console.error("Every site failed.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
