// Shared types for the news automation. Erasable TypeScript only (runs under Node type stripping).

export interface FeedSource {
  name: string;
  url: string;
  /** General-news feed: its items must match the site's keywords before Claude sees them. */
  broad?: boolean;
}

export interface SiteConfig {
  topic: string;
  feeds: FeedSource[];
  /** Whole-word, case-insensitive; applied to items from feeds marked `broad`. */
  keywords: string[];
  maxDraftsPerRun: number;
  lookbackHours: number;
  /** Publish drafts that pass the editor check, with no human review. Off when not set. */
  autoPublish?: boolean;
  /** With autoPublish: most automation articles published per rolling 24 hours. Default 8. */
  maxPublishedPerDay?: number;
}

export interface FeedItem {
  title: string;
  url: string;
  summary: string;
  publishedAt: string | null;
  publisher: string;
  feedName: string;
}

export interface SiteContext {
  websiteId: string;
  slug: string;
  name: string;
  topic: string;
  defaultAuthor: string;
  categories: { id: string; slug: string; name: string }[];
}

export interface DraftInput {
  site: SiteContext;
  item: FeedItem;
  sourceText: string | null;
  /** Headlines this site covered recently, newest first, for Claude to check the story against. */
  coveredHeadlines?: string[];
}

export interface DraftOutput {
  relevant: boolean;
  already_covered: boolean;
  reason: string;
  title: string;
  excerpt: string;
  content_html: string;
  seo_title: string;
  meta_description: string;
  focus_keyword: string;
  category_slug: string | null;
}

export type DraftResult =
  | { kind: "draft"; draft: DraftOutput; model: string }
  | { kind: "off_topic"; reason: string }
  | { kind: "duplicate"; reason: string }
  | { kind: "refused"; detail: string }
  | { kind: "truncated" };

export type DraftWriter = (input: DraftInput) => Promise<DraftResult>;

/** The editor's verdict on a draft. Only a passed draft is published automatically. */
export interface CheckResult {
  passed: boolean;
  /** One short sentence per problem found; empty when there are none. */
  problems: string[];
}

export type DraftChecker = (input: DraftInput, draft: DraftOutput) => Promise<CheckResult>;

export type SeenOutcome = "drafted" | "off_topic" | "refused" | "truncated" | "too_thin" | "failed";
