// News feeds per website. Edit freely: no other code changes needed.
// Check every feed with `npm run automation -- --check-feeds` after editing.
// `broad: true` marks general-news feeds whose items must match the site's keywords first.
import type { SiteConfig } from "../lib/types.ts";

const DEFAULTS = { maxDraftsPerRun: 3, lookbackHours: 48 };

const TAHAWULTECH = { name: "TahawulTech", url: "https://www.tahawultech.com/feed/" };
const INTELLIGENT_CIO = { name: "Intelligent CIO Middle East", url: "https://www.intelligentcio.com/me/feed/" };
const TECHCRUNCH_MENA = { name: "TechCrunch MENA", url: "https://techcrunch.com/tag/mena/feed/" };
const WAMDA = { name: "Wamda", url: "https://www.wamda.com/feed" };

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
      { name: "The National", url: "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml", broad: true },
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
      { name: "Arabian Business", url: "https://www.arabianbusiness.com/feed", broad: true },
      { name: "AGBI", url: "https://www.agbi.com/feed/", broad: true },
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
      "Cybersecurity affecting the Middle East and North Africa: attacks, breaches, vulnerabilities, threat actors and security policy in the region, and major global threats that hit organisations there.",
    keywords: [
      "Middle East", "MENA", "Gulf", "GCC", "UAE", "Emirates", "Dubai", "Abu Dhabi", "Saudi", "Qatar", "Kuwait",
      "Bahrain", "Oman", "Egypt", "Iran", "Israel", "Jordan", "Lebanon", "Iraq", "Morocco", "Turkey",
    ],
    feeds: [
      { name: "Security MEA", url: "https://securitymea.com/feed/" },
      { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews", broad: true },
      { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/", broad: true },
      { name: "The Record", url: "https://therecord.media/feed", broad: true },
      { name: "SecurityWeek", url: "https://www.securityweek.com/feed/", broad: true },
      { name: "Dark Reading", url: "https://www.darkreading.com/rss.xml", broad: true },
    ],
  },
  "saudi-future-tech": {
    ...DEFAULTS,
    topic:
      "Technology and innovation in Saudi Arabia: Vision 2030 projects, startups and investment, AI and deep tech, giga-projects and digital transformation.",
    keywords: ["Saudi", "Riyadh", "Jeddah", "NEOM", "KSA", "Vision 2030", "PIF"],
    feeds: [
      { name: "AGBI", url: "https://www.agbi.com/feed/", broad: true },
      { name: "Arabian Business", url: "https://www.arabianbusiness.com/feed", broad: true },
      { ...TECHCRUNCH_MENA, broad: true },
      { ...WAMDA, broad: true },
    ],
  },
};
