"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Globe, Pencil, Save, Search, X } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { Article, ArticleInput, WebsiteSettingsPayload } from "@/lib/types";
import { extractArticleContentText } from "@/lib/utils";
import { ArticleStatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";

interface SeoManagementPanelProps {
  lockedWebsiteId?: string;
}

export function SeoManagementPanel({ lockedWebsiteId }: SeoManagementPanelProps) {
  const {
    websites,
    articles,
    getSettingsByWebsite,
    getTagIdsForArticle,
    updateWebsiteSettings,
    updateArticle,
  } = useCms();
  const toast = useToast();

  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>(
    lockedWebsiteId || websites[0]?.id || ""
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Website-level SEO & Sitemap configuration
  const [seoSuffix, setSeoSuffix] = useState("");
  const [defaultMetaDesc, setDefaultMetaDesc] = useState("");
  const [defaultOgImage, setDefaultOgImage] = useState("");
  const [sitemapEnabled, setSitemapEnabled] = useState(true);
  const [allowIndexingSite, setAllowIndexingSite] = useState(true);
  const [publisherName, setPublisherName] = useState("");
  const [savingSiteSeo, setSavingSiteSeo] = useState(false);

  // Per-Article SEO Editor Modal
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [canonicalUrl, setCanonicalUrl] = useState("");
  const [ogTitle, setOgTitle] = useState("");
  const [ogDescription, setOgDescription] = useState("");
  const [ogImage, setOgImage] = useState("");
  const [twitterTitle, setTwitterTitle] = useState("");
  const [twitterDescription, setTwitterDescription] = useState("");
  const [schemaType, setSchemaType] = useState<
    "NewsArticle" | "Article" | "BlogPosting" | "TechArticle"
  >("NewsArticle");
  const [schemaSection, setSchemaSection] = useState("");
  const [schemaKeywords, setSchemaKeywords] = useState("");
  const [allowIndexing, setAllowIndexing] = useState(true);
  const [includeInSitemap, setIncludeInSitemap] = useState(true);
  const [savingArticleSeo, setSavingArticleSeo] = useState(false);

  const activeWebsiteId = lockedWebsiteId || selectedWebsiteId || websites[0]?.id || "";
  const activeWebsite = websites.find((w) => w.id === activeWebsiteId);

  useEffect(() => {
    if (!lockedWebsiteId && !selectedWebsiteId && websites.length > 0) {
      setSelectedWebsiteId(websites[0].id);
    }
  }, [lockedWebsiteId, selectedWebsiteId, websites]);

  useEffect(() => {
    if (!activeWebsiteId) return;
    const siteSettings = getSettingsByWebsite(activeWebsiteId);
    setSeoSuffix(siteSettings.seo_title_suffix ?? "");
    setDefaultMetaDesc(siteSettings.default_meta_description ?? "");
    setDefaultOgImage(siteSettings.default_og_image ?? "");
    setSitemapEnabled(siteSettings.sitemap_enabled ?? true);
    setAllowIndexingSite(siteSettings.allow_indexing ?? true);
    setPublisherName(siteSettings.publisher_name ?? activeWebsite?.name ?? "");
  }, [activeWebsite?.name, activeWebsiteId, getSettingsByWebsite]);

  const websiteArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles
      .filter((a) => a.website_id === activeWebsiteId)
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          (a.seo_title || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }, [activeWebsiteId, articles, searchQuery]);

  const handleSaveWebsiteSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWebsiteId) return;
    setSavingSiteSeo(true);
    try {
      const existing = getSettingsByWebsite(activeWebsiteId);
      const next: WebsiteSettingsPayload = {
        ...existing,
        seo_title_suffix: seoSuffix.trim(),
        default_meta_description: defaultMetaDesc.trim(),
        default_og_image: defaultOgImage.trim(),
        sitemap_enabled: sitemapEnabled,
        allow_indexing: allowIndexingSite,
        publisher_name: publisherName.trim() || activeWebsite?.name,
      };
      await updateWebsiteSettings(activeWebsiteId, next);
      toast.success("Website SEO & sitemap settings saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save SEO settings.");
    } finally {
      setSavingSiteSeo(false);
    }
  };

  const openArticleSeoEditor = (article: Article) => {
    setEditingArticle(article);
    setSeoTitle(article.seo_title || "");
    setMetaDescription(article.meta_description || "");
    setCanonicalUrl(article.canonical_url || "");
    setOgTitle(article.og_title || "");
    setOgDescription(article.og_description || "");
    setOgImage(article.og_image || "");
    setTwitterTitle(article.twitter_title || "");
    setTwitterDescription(article.twitter_description || "");
    setSchemaType(article.structured_data?.schema_type || "NewsArticle");
    setSchemaSection(article.structured_data?.section || "");
    setSchemaKeywords(article.structured_data?.keywords || "");
    setAllowIndexing(article.allow_indexing ?? true);
    setIncludeInSitemap(article.include_in_sitemap ?? true);
  };

  const handleSaveArticleSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;
    setSavingArticleSeo(true);
    try {
      const input: ArticleInput = {
        website_id: editingArticle.website_id,
        category_id: editingArticle.category_id,
        title: editingArticle.title,
        slug: editingArticle.slug,
        excerpt: editingArticle.excerpt,
        content: extractArticleContentText(editingArticle.content),
        featured_image: editingArticle.featured_image,
        image_alt: editingArticle.image_alt,
        author: editingArticle.author,
        seo_title: seoTitle.trim() || null,
        meta_description: metaDescription.trim() || null,
        canonical_url: canonicalUrl.trim() || null,
        og_title: ogTitle.trim() || null,
        og_description: ogDescription.trim() || null,
        og_image: ogImage.trim() || null,
        twitter_title: twitterTitle.trim() || null,
        twitter_description: twitterDescription.trim() || null,
        structured_data: {
          ...(editingArticle.structured_data ?? {}),
          schema_type: schemaType,
          section: schemaSection.trim() || undefined,
          keywords: schemaKeywords.trim() || undefined,
        },
        allow_indexing: allowIndexing,
        include_in_sitemap: includeInSitemap,
        status: editingArticle.status,
        scheduled_at: editingArticle.scheduled_at,
        published_at: editingArticle.published_at,
        tag_ids: getTagIdsForArticle(editingArticle.id),
      };
      await updateArticle(editingArticle.id, input);
      toast.success(`Updated SEO metadata for "${editingArticle.title}".`);
      setEditingArticle(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update article SEO.");
    } finally {
      setSavingArticleSeo(false);
    }
  };

  return (
    <div className="space-y-6">
      {!lockedWebsiteId ? (
        <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-900">
              Select Website for SEO Management
            </span>
          </div>
          <select
            aria-label="Select website for SEO"
            value={activeWebsiteId}
            onChange={(e) => setSelectedWebsiteId(e.target.value)}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {/* Website-wide SEO, Sitemap & Indexing Settings */}
      <form
        onSubmit={(e) => void handleSaveWebsiteSeo(e)}
        className="rounded-lg border border-gray-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              Sitemap, Indexing &amp; Structured Data Defaults ({activeWebsite?.name})
            </h2>
            <p className="text-xs text-gray-500">
              Published articles remain indexable by default and are never automatically set to{" "}
              <code>noindex</code>.
            </p>
          </div>
          {activeWebsite ? (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              /api/public/sitemap?website={activeWebsite.slug}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-gray-700">
              SEO Title Suffix
            </label>
            <input
              type="text"
              value={seoSuffix}
              onChange={(e) => setSeoSuffix(e.target.value)}
              placeholder={`| ${activeWebsite?.name || "Publication"}`}
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">
              Schema.org Publisher Name
            </label>
            <input
              type="text"
              value={publisherName}
              onChange={(e) => setPublisherName(e.target.value)}
              placeholder={activeWebsite?.name || "Publisher Name"}
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-700">
              Default Meta Description
            </label>
            <textarea
              rows={2}
              value={defaultMetaDesc}
              onChange={(e) => setDefaultMetaDesc(e.target.value)}
              placeholder="Fallback meta description for the publication"
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-700">
              Default Open Graph Image URL
            </label>
            <input
              type="url"
              value={defaultOgImage}
              onChange={(e) => setDefaultOgImage(e.target.value)}
              placeholder="https://..."
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={sitemapEnabled}
              onChange={(e) => setSitemapEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-gray-900"
            />
            <span>Include publication in public sitemap feed</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={allowIndexingSite}
              onChange={(e) => setAllowIndexingSite(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-gray-900"
            />
            <span>Allow search engine indexing by default (index, follow)</span>
          </label>
        </div>

        <div className="flex justify-end border-t border-gray-100 pt-3">
          <button
            type="submit"
            disabled={savingSiteSeo}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{savingSiteSeo ? "Saving..." : "Save SEO Defaults"}</span>
          </button>
        </div>
      </form>

      {/* Per-Article SEO Audit & Editor */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-semibold text-gray-900">
            Article SEO, Open Graph, Twitter &amp; Structured Data ({websiteArticles.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles..."
              className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3">SEO Title</th>
                  <th className="px-4 py-3">OG / Twitter</th>
                  <th className="px-4 py-3">Indexing</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Edit SEO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {websiteArticles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">
                      No articles found for this website.
                    </td>
                  </tr>
                ) : (
                  websiteArticles.map((article) => (
                    <tr key={article.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{article.title}</p>
                        <p className="font-mono text-xs text-gray-500">/{article.slug}</p>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-gray-700">
                        {article.seo_title || (
                          <span className="text-gray-400">Using article title</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                        {article.og_title || article.twitter_title ? "Custom" : "Inherited"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 font-medium ${
                            article.allow_indexing
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {article.allow_indexing ? "index" : "noindex"}
                        </span>
                        {article.include_in_sitemap ? (
                          <span className="ml-1.5 text-gray-500">· sitemap</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <ArticleStatusBadge status={article.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openArticleSeoEditor(article)}
                          className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Manage SEO</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Article SEO Modal */}
      {editingArticle ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveArticleSeo(e)}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-gray-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Manage Article SEO &amp; Social Metadata
                </h3>
                <p className="text-xs text-gray-500">{editingArticle.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingArticle(null)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="flex justify-between">
                  <label className="text-xs font-medium text-gray-700">SEO Title</label>
                  <span className="text-xs text-gray-500">{seoTitle.length} / 60</span>
                </div>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex justify-between">
                  <label className="text-xs font-medium text-gray-700">Meta Description</label>
                  <span className="text-xs text-gray-500">{metaDescription.length} / 160</span>
                </div>
                <textarea
                  rows={2}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700">Canonical URL</label>
                <input
                  type="url"
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder={`https://${activeWebsite?.primary_domain}/articles/${editingArticle.slug}`}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700">Open Graph Title</label>
                <input
                  type="text"
                  value={ogTitle}
                  onChange={(e) => setOgTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">Open Graph Image URL</label>
                <input
                  type="url"
                  value={ogImage}
                  onChange={(e) => setOgImage(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700">
                  Open Graph Description
                </label>
                <textarea
                  rows={2}
                  value={ogDescription}
                  onChange={(e) => setOgDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700">Twitter Title</label>
                <input
                  type="text"
                  value={twitterTitle}
                  onChange={(e) => setTwitterTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Structured Data Type
                </label>
                <select
                  value={schemaType}
                  onChange={(e) =>
                    setSchemaType(
                      e.target.value as
                        | "NewsArticle"
                        | "Article"
                        | "BlogPosting"
                        | "TechArticle"
                    )
                  }
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                >
                  <option value="NewsArticle">NewsArticle</option>
                  <option value="Article">Article</option>
                  <option value="BlogPosting">BlogPosting</option>
                  <option value="TechArticle">TechArticle</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700">
                  Twitter Description
                </label>
                <textarea
                  rows={2}
                  value={twitterDescription}
                  onChange={(e) => setTwitterDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Schema Article Section
                </label>
                <input
                  type="text"
                  value={schemaSection}
                  onChange={(e) => setSchemaSection(e.target.value)}
                  placeholder="e.g. Artificial Intelligence"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Schema Keywords
                </label>
                <input
                  type="text"
                  value={schemaKeywords}
                  onChange={(e) => setSchemaKeywords(e.target.value)}
                  placeholder="comma, separated, keywords"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-5 sm:col-span-2 pt-1">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={allowIndexing}
                    onChange={(e) => setAllowIndexing(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-gray-900"
                  />
                  <span>Allow search indexing (index)</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={includeInSitemap}
                    onChange={(e) => setIncludeInSitemap(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-gray-900"
                  />
                  <span>Include in sitemap</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setEditingArticle(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingArticleSeo}
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {savingArticleSeo ? "Saving..." : "Save Article SEO"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
