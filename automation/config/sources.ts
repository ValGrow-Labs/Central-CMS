// News feeds per website. Edit freely: no other code changes needed.
// Check every feed with `npm run automation -- --check-feeds` after editing.
// `broad: true` marks general-news feeds whose items must match the site's keywords first.
import type { SiteConfig } from "../lib/types.ts";

// autoPublish: drafts that pass the automatic editor check go live with no human review (set it
// to false for a site to send its drafts to the Review page instead). maxPublishedPerDay caps
// what the automation publishes per site in any 24 hours.
const DEFAULTS = { maxDraftsPerRun: 3, lookbackHours: 48, autoPublish: true, maxPublishedPerDay: 8 };

const TAHAWULTECH = { name: "TahawulTech", url: "https://www.tahawultech.com/feed/" };
const INTELLIGENT_CIO = { name: "Intelligent CIO Middle East", url: "https://www.intelligentcio.com/me/feed/" };
const TECHCRUNCH_MENA = { name: "TechCrunch MENA", url: "https://techcrunch.com/tag/mena/feed/" };
const WAMDA = { name: "Wamda", url: "https://www.wamda.com/feed" };
const THE_NATIONAL = { name: "The National", url: "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml" };
const AGBI = { name: "AGBI", url: "https://www.agbi.com/feed/" };
// Not used: Arabian Business and Dark Reading block their article pages and give short
// summaries, so every story from them is skipped as too thin.

export const SITE_SOURCES: Record<string, SiteConfig> = {
  "ai-watch-mena": {
    ...DEFAULTS,
    topic:
      "Artificial intelligence in the Middle East and North Africa: AI companies and products, government AI strategy and regulation, AI investment, data centres and adoption across the Gulf, Saudi Arabia, the UAE, Egypt and the wider region.",
    keywords: ["AI", "artificial intelligence", "generative", "GenAI", "machine learning", "LLM", "ChatGPT", "OpenAI", "data centre", "data center"],
    feeds: [
      { ...TAHAWULTECH, broad: true },
      { ...INTELLIGENT_CIO, broad: true },
      { ...TECHCRUNCH_MENA, broad: true },
      { ...THE_NATIONAL, broad: true },
    ],
  },
  "dubai-startups-daily": {
    ...DEFAULTS,
    topic:
      "Startups and founders in Dubai and the UAE: funding rounds, launches, accelerators, venture capital, acquisitions and the wider startup ecosystem.",
    keywords: ["startup", "start-up", "founder", "seed", "Series A", "Series B", "raises", "funding", "venture", "accelerator", "incubator", "unicorn"],
    feeds: [
      WAMDA,
      TECHCRUNCH_MENA,
      { ...AGBI, broad: true },
      { ...THE_NATIONAL, broad: true },
    ],
  },
  "gulf-saas-review": {
    ...DEFAULTS,
    topic:
      "SaaS and B2B software companies in the GCC: funding, product launches, enterprise software and cloud adoption, partnerships and acquisitions.",
    keywords: ["SaaS", "software", "cloud", "platform", "B2B", "enterprise", "ERP", "CRM", "fintech", "subscription"],
    feeds: [
      { ...TAHAWULTECH, broad: true },
      { ...INTELLIGENT_CIO, broad: true },
      { ...WAMDA, broad: true },
      { ...TECHCRUNCH_MENA, broad: true },
    ],
  },
  "mena-cyberwire": {
    ...DEFAULTS,
    topic:
      "Cybersecurity news for security teams and IT leaders in the Middle East and North Africa: attacks, breaches, threat actors and security policy in the region, plus major global cyber news that matters to organisations there (widely exploited vulnerabilities, large breaches, ransomware campaigns, law-enforcement actions). Not minor local incidents elsewhere with no wider relevance, and not sponsored or vendor-promotional pieces about a product.",
    // All feeds are security-only, so none needs the keyword filter: global cyber news is in scope
    // and Claude turns down stories that don't matter to the region (owner's call, 11 Dec 2026).
    keywords: [],
    feeds: [
      { name: "Security MEA", url: "https://securitymea.com/feed/" },
      { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews" },
      { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/" },
      { name: "The Record", url: "https://therecord.media/feed" },
      { name: "SecurityWeek", url: "https://www.securityweek.com/feed/" },
    ],
  },
  "saudi-future-tech": {
    ...DEFAULTS,
    topic:
      "Technology and innovation in Saudi Arabia: Vision 2030 projects, startups and investment, AI and deep tech, giga-projects and digital transformation.",
    keywords: ["Saudi", "Riyadh", "Jeddah", "NEOM", "KSA", "Vision 2030", "PIF"],
    feeds: [
      { ...AGBI, broad: true },
      { ...THE_NATIONAL, broad: true },
      { ...TECHCRUNCH_MENA, broad: true },
      { ...WAMDA, broad: true },
    ],
  },
};
