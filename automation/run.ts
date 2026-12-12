// One automation run: for every site, read its feeds, pick new stories and have Claude draft
// them. With autoPublish on (the default in config/sources.ts), a second Claude pass checks each
// draft and the ones that pass are published at once, up to maxPublishedPerDay per site. Drafts
// that fail the check, and every draft of a site with autoPublish off, wait on the Review page.
//
//   npm run automation                    real run (needs ANTHROPIC_API_KEY)
//   npm run automation -- --dry-run       calls Claude, prints the drafts, writes nothing
//   npm run automation -- --site=<slug>   one site only
//   npm run automation -- --check-feeds   only checks that the feeds work (no Claude, no writes)
import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";
import { SITE_SOURCES } from "./config/sources.ts";
import { buildArticleRow } from "./lib/article-row.ts";
import { DraftOutputError, createClaudeWriter } from "./lib/claude.ts";
import { createClaudeEditor } from "./lib/editor.ts";
import {
  acquireLock,
  countAutoPublishedSince,
  createServiceClient,
  insertDraft,
  loadRecentArticles,
  loadSeenUrls,
  loadSiteContexts,
  loadTakenSlugs,
  publishAutomatically,
  recordSeen,
  releaseLock,
} from "./lib/db.ts";
import { filterBroadItems, selectCandidates } from "./lib/dedupe.ts";
import { fetchAllFeeds } from "./lib/feeds.ts";
import { unwrapLinks } from "./lib/html.ts";
import { uniqueSlug } from "./lib/slug.ts";
import { fetchSourceText, isTooThin } from "./lib/source-text.ts";
import type {
  CheckResult,
  DraftChecker,
  DraftInput,
  DraftOutput,
  DraftWriter,
  FeedItem,
  SeenOutcome,
  SiteConfig,
  SiteContext,
} from "./lib/types.ts";

export interface SiteSummary {
  slug: string;
  /** Items read from the site's feeds. */
  fetched: number;
  /** Items skipped as already seen, repeated, or older than the lookback window. */
  duplicates: number;
  offTopic: number;
  tooThin: number;
  drafted: number;
  /** Drafts that passed the editor check and went live. */
  published: number;
  /** Drafts saved for the Review page because they failed the editor check or could not be published. */
  held: number;
  /** The site had already published its daily limit, so it was skipped. */
  limitReached: boolean;
  /** Stories that could not be drafted (errors, refusals, cut-off answers), plus site-level errors. */
  failed: number;
  feedErrors: { feed: string; error: string }[];
}

export interface RunSummary {
  sites: SiteSummary[];
  /** The run counts as failed: a site failed and no site drafted or judged a story. Exit code 1. */
  allFailed: boolean;
  skippedLocked: boolean;
  /** Set when Claude rejected the credentials or the request itself; the run stopped early. */
  fatal?: string;
}

export interface RunDeps {
  db: SupabaseClient;
  writer: DraftWriter;
  /** The editor check for sites with autoPublish. Without it nothing is published. */
  checker?: DraftChecker;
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
/** How many recent headlines Claude checks each story against (bounds the tokens per call). */
const COVERED_HEADLINES_SENT = 40;
/** Claude calls per site per run: at most this many times maxDraftsPerRun. */
const CLAUDE_CALLS_PER_DRAFT = 2;
/** Stories looked at (page fetched) per site per run: at most this many times maxDraftsPerRun. */
const STORIES_CONSIDERED_PER_DRAFT = 6;
/** Daily publishing limit per site when the config doesn't set one. */
const DEFAULT_MAX_PUBLISHED_PER_DAY = 8;
const DAY_MS = 24 * 3_600_000;

function emptySummary(slug: string): SiteSummary {
  return {
    slug,
    fetched: 0,
    duplicates: 0,
    offTopic: 0,
    tooThin: 0,
    drafted: 0,
    published: 0,
    held: 0,
    limitReached: false,
    failed: 0,
    feedErrors: [],
  };
}

/** Runs the editor check. A missing or failing editor holds the draft; it never stops the run. */
async function runCheck(checker: DraftChecker | undefined, input: DraftInput, draft: DraftOutput): Promise<CheckResult> {
  if (!checker) return { passed: false, problems: ["No editor check is set up, so nothing is published automatically."] };
  try {
    return await checker(input, draft);
  } catch (err) {
    return { passed: false, problems: [`The editor check failed: ${message(err)}`] };
  }
}

function siteFailed(s: SiteSummary, feedCount: number): boolean {
  const allFeedsDown = feedCount > 0 && s.feedErrors.length >= feedCount;
  return allFeedsDown || (s.failed > 0 && s.drafted + s.offTopic === 0);
}

/** A site where Claude did its job at least once this run. Too-thin stories don't count. */
function siteWorked(s: SiteSummary): boolean {
  return s.drafted + s.offTopic > 0;
}

/**
 * How a failed story is handled:
 * - fatal: credentials or the request itself were rejected (4xx other than 408/409/429). Every
 *   further call would fail too, so the run stops and remembers nothing.
 * - bad_output: Claude answered but the answer can't be used. Remembered as 'failed'.
 * - transient: rate limits, overload, 5xx, network or database errors. Not remembered, so the
 *   story is tried again next run.
 */
export function classifyFailure(err: unknown): "fatal" | "bad_output" | "transient" {
  if (err instanceof DraftOutputError) return "bad_output";
  if (err instanceof CredentialsError) return "fatal";
  const status = typeof err === "object" && err !== null ? (err as { status?: unknown }).status : undefined;
  if (typeof status === "number" && status >= 400 && status < 500 && ![408, 409, 429].includes(status)) return "fatal";
  return "transient";
}

/** Shared between sites: the first fatal error stops every site. */
interface RunAbort {
  error: unknown;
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
  log: (l: string) => void,
  abort: RunAbort
): Promise<SiteSummary> {
  const summary = emptySummary(site.slug);
  const now = deps.now ?? (() => new Date());
  const tag = `[${site.slug}]`;
  try {
    const autoPublish = config.autoPublish === true;
    // Drafts this run may make: the per-run limit, and with autoPublish the room left under the
    // daily publishing limit. A site at its limit is skipped before any feed or Claude call.
    let room = config.maxDraftsPerRun;
    if (autoPublish) {
      const limit = config.maxPublishedPerDay ?? DEFAULT_MAX_PUBLISHED_PER_DAY;
      const published = await countAutoPublishedSince(deps.db, site.websiteId, new Date(now().getTime() - DAY_MS));
      room = Math.min(room, Math.max(0, limit - published));
      if (room === 0) {
        summary.limitReached = true;
        log(`${tag} daily limit reached: ${published} of ${limit} published in the last 24 hours, skipped`);
        return summary;
      }
    }

    const { items, errors } = await fetchAllFeeds(config.feeds, { fetchImpl: deps.fetchImpl });
    summary.fetched = items.length;
    summary.feedErrors = errors;
    for (const e of errors) log(`${tag} feed ${e.feed} failed: ${e.error}`);

    const broad = new Set(config.feeds.filter((f) => f.broad).map((f) => f.name));
    const onTopic = filterBroadItems(items, broad, config.keywords);
    const [seenUrls, recent, taken] = await Promise.all([
      loadSeenUrls(deps.db, site.websiteId),
      loadRecentArticles(deps.db, site.websiteId, new Date(now().getTime() - RECENT_TITLE_HOURS * 3_600_000)),
      loadTakenSlugs(deps.db, site.websiteId),
    ]);
    const recentTitles = recent.flatMap((a) => [a.title, ...a.sourceTitles]);
    // Headlines Claude checks each story against, newest first; drafts from this run are added as they're made.
    const covered = recent.map((a) => a.title);
    const fresh = selectCandidates(onTopic, {
      seenUrls,
      recentTitles,
      now: now(),
      lookbackHours: config.lookbackHours,
      limit: Number.POSITIVE_INFINITY,
    });
    summary.duplicates = onTopic.length - fresh.length;
    // Cost cap: the writer sees at most 2 × room stories per site per run. Thin stories cost
    // only a page fetch, so they don't use that budget; the wider cap bounds the fetches.
    const claudeBudget = CLAUDE_CALLS_PER_DRAFT * room;
    const candidates = fresh.slice(0, STORIES_CONSIDERED_PER_DRAFT * room);
    let claudeCalls = 0;

    const markSeen = async (item: FeedItem, outcome: SeenOutcome) => {
      if (!opts.dryRun) await recordSeen(deps.db, site.websiteId, item.url, outcome);
    };

    for (const item of candidates) {
      if (abort.error || summary.drafted >= room || claudeCalls >= claudeBudget) break;
      try {
        const sourceText = await fetchSourceText(item.url, { fetchImpl: deps.fetchImpl });
        if (isTooThin(item, sourceText)) {
          summary.tooThin++;
          await markSeen(item, "too_thin");
          continue;
        }
        const input = { site, item, sourceText, coveredHeadlines: covered.slice(0, COVERED_HEADLINES_SENT) };
        claudeCalls++;
        const result = await deps.writer(input);
        if (result.kind === "off_topic") {
          summary.offTopic++;
          log(`${tag} off topic: ${item.title} (${result.reason})`);
          await markSeen(item, "off_topic");
          continue;
        }
        if (result.kind === "duplicate") {
          summary.duplicates++;
          log(`${tag} already covered: ${item.title} (${result.reason})`);
          // The seen table only records that the story was judged; "off_topic" avoids a schema change.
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
        // A published article keeps only the source credit as a link (added by buildArticleRow).
        const draft = autoPublish ? { ...result.draft, content_html: unwrapLinks(result.draft.content_html) } : result.draft;
        const check = autoPublish ? await runCheck(deps.checker, input, draft) : null;
        const built = buildArticleRow(input, draft, slug, result.model);
        const row = check
          ? {
              ...built,
              generation_meta: {
                ...(built.generation_meta as Record<string, unknown>),
                editor_check: { passed: check.passed, problems: check.problems, checked_at: now().toISOString() },
              },
            }
          : built;
        if (opts.dryRun) {
          covered.unshift(result.draft.title.trim());
          summary.drafted++;
          const category = site.categories.find((c) => c.id === row.category_id)?.slug ?? "none";
          const verdict = check ? `\neditor: ${check.passed ? "would publish" : `would hold (${check.problems.join(" ")})`}` : "";
          log(`${tag} DRY RUN draft: ${row.title} (/${slug}), category ${category}, from ${item.url}\n${row.content}${verdict}`);
          continue;
        }
        const articleId = await insertDraft(deps.db, row, { url: item.url, title: item.title, publisher: item.publisher });
        taken.add(slug);
        covered.unshift(result.draft.title.trim());
        summary.drafted++;
        await markSeen(item, "drafted");
        if (!check) {
          log(`${tag} drafted: ${row.title}`);
          continue;
        }
        if (!check.passed) {
          summary.held++;
          log(`${tag} held for review: ${row.title} (${check.problems.join(" ")})`);
          continue;
        }
        try {
          await publishAutomatically(deps.db, articleId, site.websiteId);
          summary.published++;
          log(`${tag} published: ${row.title}`);
        } catch (err) {
          summary.held++;
          log(`${tag} saved but could not publish, left for review: ${row.title}: ${message(err)}`);
        }
      } catch (err) {
        const kind = classifyFailure(err);
        if (kind === "fatal") {
          abort.error ??= err;
          break;
        }
        summary.failed++;
        if (kind === "bad_output") {
          log(`${tag} failed: ${item.title}: ${message(err)}`);
          await markSeen(item, "failed").catch((e) => log(`${tag} could not record ${item.url}: ${message(e)}`));
        } else {
          log(`${tag} failed, will retry next run: ${item.title}: ${message(err)}`);
        }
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
    sites.some((s) => siteFailed(s, sources[s.slug]?.feeds.length ?? 0)) && !sites.some(siteWorked);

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
    const abort: RunAbort = { error: null };
    const sites = await Promise.all(contexts.map((site) => runSite(site, sources[site.slug], deps, opts, log, abort)));
    if (abort.error) {
      const fatal = message(abort.error);
      log(`Stopped: Claude rejected the request (${fatal}). Check ANTHROPIC_API_KEY and the Claude Console account (credits, model access). Nothing was marked as seen.`);
      return { sites, allFailed: true, skippedLocked: false, fatal };
    }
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
  if (s.published + s.held > 0) parts.splice(3, 0, `published ${s.published}`, `held for review ${s.held}`);
  if (s.limitReached) parts.unshift("daily limit reached");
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
  const client = opts.checkFeeds ? null : new Anthropic();
  const writer: DraftWriter = client
    ? createClaudeWriter(client)
    : async () => {
        throw new Error("not used when checking feeds");
      };
  const checker = client ? createClaudeEditor(client) : undefined;
  const started = Date.now();
  const summary = await runAutomation({ db, writer, checker }, opts);
  if (!summary.skippedLocked && !opts.checkFeeds) {
    for (const site of summary.sites) console.log(formatSummary(site));
    console.log(`Run finished in ${Math.round((Date.now() - started) / 1000)} s${opts.dryRun ? " (dry run, nothing saved)" : ""}.`);
  }
  if (summary.allFailed) {
    console.error(summary.fatal ? "Run stopped." : "Run failed: no site could draft or judge a story.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
