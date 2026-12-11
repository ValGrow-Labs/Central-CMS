"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Eye,
  FolderOpen,
  ImagePlus,
  MessageSquareWarning,
  Plus,
  Save,
  Send,
  Tag,
  ThumbsUp,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useCms } from "@/lib/cms-store";
import {
  Article,
  ArticleInput,
  ArticleStatus,
  ArticleStructuredData,
  MediaAsset,
} from "@/lib/types";
import {
  buildArticleStructuredData,
  extractArticleContentText,
  formatDateTime,
  slugify,
  toDateInputValue,
  toDateTimeLocalValue,
  todayISODate,
} from "@/lib/utils";
import { ArticleStatusBadge } from "./StatusBadge";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaLibraryPanel } from "./panels/MediaLibraryPanel";
import { useToast } from "./ToastProvider";

interface ArticleFormProps {
  existingArticle?: Article;
  lockedWebsiteId?: string;
  backHref?: string;
  editBasePath?: string;
}

export function ArticleForm({
  existingArticle,
  lockedWebsiteId,
  backHref = "/articles",
  editBasePath = "/articles",
}: ArticleFormProps) {
  const router = useRouter();
  const toast = useToast();
  const {
    websites,
    articles,
    approvals,
    settings,
    canApproveWebsite,
    getCategoriesByWebsite,
    getTagsByWebsite,
    getTagIdsForArticle,
    createArticle,
    updateArticle,
    deleteArticle,
    transitionArticleStatus,
    addTag,
    uploadFeaturedImage,
  } = useCms();

  const [websiteId, setWebsiteId] = useState<string>(
    lockedWebsiteId || existingArticle?.website_id || websites[0]?.id || ""
  );
  const [categoryId, setCategoryId] = useState<string>(
    existingArticle?.category_id || ""
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() =>
    existingArticle ? getTagIdsForArticle(existingArticle.id) : []
  );
  const [quickTagName, setQuickTagName] = useState("");
  const [addingTag, setAddingTag] = useState(false);

  const [title, setTitle] = useState<string>(existingArticle?.title ?? "");
  const [slug, setSlug] = useState<string>(existingArticle?.slug ?? "");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState<boolean>(
    Boolean(existingArticle?.slug)
  );
  const [excerpt, setExcerpt] = useState<string>(existingArticle?.excerpt ?? "");
  const [content, setContent] = useState<string>(
    existingArticle ? extractArticleContentText(existingArticle.content) : ""
  );
  const [featuredImage, setFeaturedImage] = useState<string>(
    existingArticle?.featured_image ?? ""
  );
  const [imageAlt, setImageAlt] = useState<string>(existingArticle?.image_alt ?? "");
  const [author, setAuthor] = useState<string>(
    existingArticle?.author ?? settings.defaultAuthor
  );
  const [status, setStatus] = useState<ArticleStatus>(
    existingArticle?.status ?? "draft"
  );
  const [publishedAt, setPublishedAt] = useState<string>(
    existingArticle?.published_at
      ? toDateInputValue(existingArticle.published_at)
      : todayISODate()
  );
  const [scheduledAt, setScheduledAt] = useState<string>(
    existingArticle?.scheduled_at
      ? toDateTimeLocalValue(existingArticle.scheduled_at)
      : ""
  );

  // SEO & Social Metadata
  const [seoTitle, setSeoTitle] = useState<string>(existingArticle?.seo_title ?? "");
  const [metaDescription, setMetaDescription] = useState<string>(
    existingArticle?.meta_description ?? ""
  );
  const [focusKeyword, setFocusKeyword] = useState<string>(
    existingArticle?.structured_data?.focus_keyword ??
      existingArticle?.structured_data?.keywords ??
      ""
  );
  const [canonicalUrl, setCanonicalUrl] = useState<string>(
    existingArticle?.canonical_url ?? ""
  );
  const [ogImage, setOgImage] = useState<string>(existingArticle?.og_image ?? "");
  const [ogTitle, setOgTitle] = useState<string>(existingArticle?.og_title ?? "");
  const [ogDescription, setOgDescription] = useState<string>(
    existingArticle?.og_description ?? ""
  );
  const [twitterTitle, setTwitterTitle] = useState<string>(
    existingArticle?.twitter_title ?? ""
  );
  const [twitterDescription, setTwitterDescription] = useState<string>(
    existingArticle?.twitter_description ?? ""
  );
  const [schemaType, setSchemaType] = useState<
    "NewsArticle" | "Article" | "BlogPosting" | "TechArticle"
  >(existingArticle?.structured_data?.schema_type ?? "NewsArticle");
  const [allowIndexing, setAllowIndexing] = useState<boolean>(
    existingArticle?.allow_indexing ?? true
  );
  const [includeInSitemap, setIncludeInSitemap] = useState<boolean>(
    existingArticle?.include_in_sitemap ?? true
  );

  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [activeReviewDecision, setActiveReviewDecision] = useState<
    "approved" | "rejected" | "changes_requested" | null
  >(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const reviewInFlightRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState<"featured" | "og" | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (lockedWebsiteId) {
      setWebsiteId(lockedWebsiteId);
    } else if (!websiteId && websites.length > 0) {
      setWebsiteId(websites[0].id);
    }
  }, [lockedWebsiteId, websiteId, websites]);

  useEffect(() => {
    if (existingArticle) {
      setSelectedTagIds(getTagIdsForArticle(existingArticle.id));
    }
  }, [existingArticle, getTagIdsForArticle]);

  useEffect(() => {
    if (existingArticle?.id && existingArticle?.status) {
      setStatus(existingArticle?.status);
    }
  }, [existingArticle?.id, existingArticle?.status]);

  const currentWebsite = websites.find((w) => w.id === websiteId);
  const canApprove = existingArticle
    ? canApproveWebsite(existingArticle.website_id)
    : false;
  const latestApproval = useMemo(
    () =>
      existingArticle
        ? approvals.find((ap) => ap.article_id === existingArticle.id)
        : undefined,
    [approvals, existingArticle]
  );

  const availableCategories = useMemo(
    () => (websiteId ? getCategoriesByWebsite(websiteId) : []),
    [getCategoriesByWebsite, websiteId]
  );

  const availableTags = useMemo(
    () => (websiteId ? getTagsByWebsite(websiteId) : []),
    [getTagsByWebsite, websiteId]
  );

  useEffect(() => {
    if (!websiteId) return;
    if (availableCategories.length === 0) {
      setCategoryId("");
    } else if (categoryId && !availableCategories.some((c) => c.id === categoryId)) {
      setCategoryId("");
    }
    setSelectedTagIds((prev) =>
      prev.filter((tid) => availableTags.some((t) => t.id === tid))
    );
  }, [availableCategories, availableTags, categoryId, websiteId]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugManuallyEdited && settings.autoSlug) {
      setSlug(slugify(value));
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleQuickAddTag = async () => {
    const trimmed = quickTagName.trim();
    if (!trimmed || !websiteId) return;
    const tagSlug = slugify(trimmed);
    if (!tagSlug) return;
    const existing = availableTags.find((t) => t.slug === tagSlug);
    if (existing) {
      if (!selectedTagIds.includes(existing.id)) {
        setSelectedTagIds((prev) => [...prev, existing.id]);
      }
      setQuickTagName("");
      return;
    }
    setAddingTag(true);
    try {
      const created = await addTag(websiteId, trimmed, tagSlug);
      setSelectedTagIds((prev) => [...prev, created.id]);
      setQuickTagName("");
      toast.success(`Tag "${created.name}" created.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create tag.");
    } finally {
      setAddingTag(false);
    }
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    if (!websiteId) {
      setError("Please select a target website before uploading an image.");
      return;
    }
    setUploadingImage(true);
    setError(null);
    try {
      const publicUrl = await uploadFeaturedImage(file, websiteId, imageAlt || title);
      setFeaturedImage(publicUrl);
      toast.success("Image uploaded to Supabase Storage.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload image to Supabase Storage."
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSelectFromMedia = (asset: MediaAsset) => {
    if (showMediaPicker === "featured") {
      setFeaturedImage(asset.public_url);
      if (!imageAlt && asset.alt_text) setImageAlt(asset.alt_text);
    } else if (showMediaPicker === "og") {
      setOgImage(asset.public_url);
    }
    setShowMediaPicker(null);
  };

  const submitWithStatus = async (overrideStatus?: ArticleStatus) => {
    setError(null);
    const targetStatus = overrideStatus ?? status;

    const trimmedTitle = title.trim();
    const finalSlug = slugify(slug || trimmedTitle);

    const failValidation = (message: string) => {
      setError(message);
      toast.error(message);
    };

    if (!websiteId) {
      failValidation("Please select a target website.");
      return;
    }
    if (!trimmedTitle) {
      failValidation("Article title is required.");
      return;
    }
    if (!finalSlug) {
      failValidation("Article slug is required.");
      return;
    }
    if (!content.trim()) {
      failValidation("Article content is required.");
      return;
    }
    if (targetStatus === "scheduled" && !scheduledAt) {
      failValidation("Please select a scheduled publication date and time.");
      return;
    }

    const duplicateSlug = articles.some(
      (item) =>
        item.website_id === websiteId &&
        item.slug === finalSlug &&
        item.id !== existingArticle?.id
    );
    if (duplicateSlug) {
      failValidation("An article with this slug already exists for the selected website.");
      return;
    }

    const isoPublishDate = publishedAt
      ? `${publishedAt}T00:00:00.000Z`
      : targetStatus === "published"
      ? new Date().toISOString()
      : null;

    const isoScheduledAt =
      targetStatus === "scheduled" && scheduledAt
        ? new Date(scheduledAt).toISOString()
        : null;

    const trimmedFocusKeyword = focusKeyword.trim();
    const nextStructuredData: ArticleStructuredData = {
      ...(existingArticle?.structured_data ?? {}),
      schema_type: schemaType,
    };
    if (trimmedFocusKeyword) {
      nextStructuredData.focus_keyword = trimmedFocusKeyword;
      if (!existingArticle?.structured_data?.keywords) {
        nextStructuredData.keywords = trimmedFocusKeyword;
      }
    } else {
      delete nextStructuredData.focus_keyword;
      if (
        !existingArticle?.structured_data?.focus_keyword &&
        existingArticle?.structured_data?.keywords
      ) {
        delete nextStructuredData.keywords;
      }
    }

    const payload: ArticleInput = {
      website_id: websiteId,
      category_id: categoryId || null,
      title: trimmedTitle,
      slug: finalSlug,
      content: content.trim(),
      excerpt: excerpt.trim() || null,
      featured_image: featuredImage.trim() || null,
      image_alt: imageAlt.trim() || null,
      author: author.trim() || null,
      seo_title: seoTitle.trim() || null,
      meta_description: metaDescription.trim() || null,
      canonical_url: canonicalUrl.trim() || null,
      og_title: ogTitle.trim() || null,
      og_description: ogDescription.trim() || null,
      og_image: ogImage.trim() || null,
      twitter_title: twitterTitle.trim() || null,
      twitter_description: twitterDescription.trim() || null,
      structured_data: nextStructuredData,
      allow_indexing: allowIndexing,
      include_in_sitemap: includeInSitemap,
      scheduled_at: isoScheduledAt,
      published_at: isoPublishDate,
      status: targetStatus,
      tag_ids: selectedTagIds,
    };

    const isReviewTarget =
      targetStatus === "approved" ||
      targetStatus === "rejected" ||
      targetStatus === "changes_requested";

    setSaving(true);
    try {
      if (existingArticle) {
        if (isReviewTarget && existingArticle.status !== targetStatus) {
          await updateArticle(existingArticle.id, {
            ...payload,
            status: existingArticle.status,
          });
          const transitioned = await transitionArticleStatus({
            articleId: existingArticle.id,
            nextStatus: targetStatus,
            comment: reviewComment.trim() || null,
          });
          setStatus(transitioned.status);
          setReviewComment("");
          toast.success(
            targetStatus === "approved"
              ? "Article approved."
              : targetStatus === "rejected"
              ? "Article rejected."
              : "Changes requested for article."
          );
        } else {
          const updated = await updateArticle(existingArticle.id, payload);
          setStatus(updated.status);
          toast.success(
            targetStatus === "published"
              ? "Article published."
              : targetStatus === "draft"
              ? "Draft saved."
              : `Article saved (${targetStatus.replace("_", " ")}).`
          );
        }
      } else if (isReviewTarget) {
        const created = await createArticle({
          ...payload,
          status: "pending_review",
        });
        try {
          await transitionArticleStatus({
            articleId: created.id,
            nextStatus: targetStatus,
            comment: reviewComment.trim() || null,
          });
          toast.success(
            targetStatus === "approved"
              ? "Article created and approved."
              : targetStatus === "rejected"
              ? "Article created and rejected."
              : "Article created with changes requested."
          );
        } catch (reviewErr) {
          toast.error(
            reviewErr instanceof Error
              ? reviewErr.message
              : "Article created, but approval decision failed."
          );
        }
        router.push(`${editBasePath}/${created.id}`);
      } else {
        const created = await createArticle(payload);
        toast.success("Article created.");
        router.push(`${editBasePath}/${created.id}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save article.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!existingArticle) return;
    setSaving(true);
    try {
      await deleteArticle(existingArticle.id);
      toast.success(`Deleted "${existingArticle.title}".`);
      router.push(backHref);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete article.";
      setError(msg);
      toast.error(msg);
      setSaving(false);
    }
  };

  const handleReviewDecision = async (
    decision: "approved" | "rejected" | "changes_requested"
  ) => {
    if (!existingArticle || reviewInFlightRef.current || submittingReview) return;
    reviewInFlightRef.current = true;
    setError(null);
    setReviewError(null);
    setSubmittingReview(true);
    setActiveReviewDecision(decision);
    try {
      const updated = await transitionArticleStatus({
        articleId: existingArticle.id,
        nextStatus: decision,
        comment: reviewComment.trim() || null,
      });
      setStatus(updated.status);
      setReviewComment("");
      toast.success(
        decision === "approved"
          ? "Article approved."
          : decision === "rejected"
          ? "Article rejected."
          : "Changes requested for article."
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to submit review decision.";
      setReviewError(msg);
      setError(msg);
      toast.error(msg);
    } finally {
      reviewInFlightRef.current = false;
      setSubmittingReview(false);
      setActiveReviewDecision(null);
    }
  };

  const previewJsonLd = useMemo(() => {
    if (!currentWebsite) return null;
    return buildArticleStructuredData(
      {
        title: title || "Untitled Article",
        slug: slug || "untitled-article",
        excerpt: excerpt || null,
        featured_image: featuredImage || null,
        author: author || null,
        published_at: publishedAt ? `${publishedAt}T00:00:00.000Z` : null,
        updated_at: new Date().toISOString(),
        canonical_url: canonicalUrl || null,
        structured_data: {
          ...(existingArticle?.structured_data ?? {}),
          schema_type: schemaType,
          keywords:
            existingArticle?.structured_data?.keywords ||
            focusKeyword.trim() ||
            undefined,
        },
      },
      currentWebsite
    );
  }, [
    author,
    canonicalUrl,
    currentWebsite,
    excerpt,
    existingArticle?.structured_data,
    featuredImage,
    focusKeyword,
    publishedAt,
    schemaType,
    slug,
    title,
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-gray-900">
                {existingArticle ? "Edit Article" : "New Article"}
              </h1>
              {existingArticle ? (
                <ArticleStatusBadge status={existingArticle.status} />
              ) : null}
            </div>
            <p className="text-xs text-gray-500">
              {currentWebsite
                ? `Scoped to ${currentWebsite.name} (${currentWebsite.primary_domain})`
                : "Select target publication"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {existingArticle ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Eye className="h-4 w-4" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            disabled={saving || uploadingImage}
            onClick={() => void submitWithStatus("draft")}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save Draft"}</span>
          </button>
          <button
            type="button"
            disabled={saving || uploadingImage}
            onClick={() => void submitWithStatus("published")}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>
              {saving
                ? "Saving..."
                : existingArticle?.status === "published"
                ? "Update Published"
                : "Publish"}
            </span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">Article Content</h2>

            <div>
              <label htmlFor="article-title" className="block text-sm font-medium text-gray-700">
                Article Title <span className="text-red-500">*</span>
              </label>
              <input
                id="article-title"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Enter article headline"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="article-slug" className="block text-sm font-medium text-gray-700">
                URL Slug <span className="text-red-500">*</span>
              </label>
              <input
                id="article-slug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="article-url-slug"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="article-excerpt" className="block text-sm font-medium text-gray-700">
                Short Description / Excerpt
              </label>
              <textarea
                id="article-excerpt"
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Concise summary shown in feeds and article cards"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="article-content" className="block text-sm font-medium text-gray-700">
                Main Article Content <span className="text-red-500">*</span>
              </label>
              <textarea
                id="article-content"
                rows={16}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the full article body (HTML or plain text)..."
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </section>

          {/* SEO & Social Metadata */}
          <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                SEO, Open Graph &amp; Twitter Metadata
              </h2>
              <p className="text-xs text-gray-500">
                Published articles stay indexable by default (never automatically set to noindex).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="seo-title" className="block text-xs font-medium text-gray-700">
                    SEO Title
                  </label>
                  <span className="text-xs text-gray-500">{seoTitle.length} / 60</span>
                </div>
                <input
                  id="seo-title"
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Custom search engine title (defaults to article title)"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="meta-desc" className="block text-xs font-medium text-gray-700">
                    SEO Meta Description
                  </label>
                  <span className="text-xs text-gray-500">{metaDescription.length} / 160</span>
                </div>
                <textarea
                  id="meta-desc"
                  rows={2}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="Search engine snippet description"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="focus-keyword" className="block text-xs font-medium text-gray-700">
                  Focus Keyword
                </label>
                <input
                  id="focus-keyword"
                  type="text"
                  value={focusKeyword}
                  onChange={(e) => setFocusKeyword(e.target.value)}
                  placeholder="Primary SEO focus keyword or keyphrase"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="canonical-url" className="block text-xs font-medium text-gray-700">
                  Canonical URL
                </label>
                <input
                  id="canonical-url"
                  type="url"
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder={
                    currentWebsite
                      ? `https://${currentWebsite.primary_domain}/articles/${slug || "slug"}`
                      : "https://..."
                  }
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="og-title" className="block text-xs font-medium text-gray-700">
                  Open Graph Title
                </label>
                <input
                  id="og-title"
                  type="text"
                  value={ogTitle}
                  onChange={(e) => setOgTitle(e.target.value)}
                  placeholder="Social share title"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="og-image" className="block text-xs font-medium text-gray-700">
                  Open Graph Image
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="og-image"
                    type="url"
                    value={ogImage}
                    onChange={(e) => setOgImage(e.target.value)}
                    placeholder="Defaults to featured image"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMediaPicker("og")}
                    className="shrink-0 rounded-md border border-gray-300 bg-white px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    title="Pick from Media Library"
                  >
                    <FolderOpen className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="og-desc" className="block text-xs font-medium text-gray-700">
                  Open Graph Description
                </label>
                <textarea
                  id="og-desc"
                  rows={2}
                  value={ogDescription}
                  onChange={(e) => setOgDescription(e.target.value)}
                  placeholder="Social share summary"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="twitter-title" className="block text-xs font-medium text-gray-700">
                  Twitter Title
                </label>
                <input
                  id="twitter-title"
                  type="text"
                  value={twitterTitle}
                  onChange={(e) => setTwitterTitle(e.target.value)}
                  placeholder="Twitter card title"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="schema-type" className="block text-xs font-medium text-gray-700">
                  Structured Data Schema
                </label>
                <select
                  id="schema-type"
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
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                >
                  <option value="NewsArticle">NewsArticle</option>
                  <option value="Article">Article</option>
                  <option value="BlogPosting">BlogPosting</option>
                  <option value="TechArticle">TechArticle</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="twitter-desc" className="block text-xs font-medium text-gray-700">
                  Twitter Description
                </label>
                <textarea
                  id="twitter-desc"
                  rows={2}
                  value={twitterDescription}
                  onChange={(e) => setTwitterDescription(e.target.value)}
                  placeholder="Twitter card description"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-5 sm:col-span-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={allowIndexing}
                    onChange={(e) => setAllowIndexing(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-gray-900"
                  />
                  <span>Allow search indexing (index)</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={includeInSitemap}
                    onChange={(e) => setIncludeInSitemap(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-gray-900"
                  />
                  <span>Include in public sitemap</span>
                </label>
              </div>
            </div>
          </section>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-6">
          <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">Publishing &amp; Taxonomy</h2>

            <div>
              <label htmlFor="target-website" className="block text-xs font-medium text-gray-700">
                Target Website <span className="text-red-500">*</span>
              </label>
              <select
                id="target-website"
                value={websiteId}
                disabled={Boolean(lockedWebsiteId)}
                onChange={(e) => setWebsiteId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none disabled:bg-gray-100 disabled:text-gray-600"
              >
                {websites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="article-status" className="block text-xs font-medium text-gray-700">
                Article Status
              </label>
              <select
                id="article-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ArticleStatus)}
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              >
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="scheduled">Scheduled</option>
                <option value="published">Published</option>
                <option value="changes_requested">Changes Requested</option>
                <option value="rejected">Rejected</option>
                <option value="archived">Archived</option>
              </select>
              <p className="mt-1 text-[11px] text-gray-500">
                Choose any status and save, or use Editorial Review below to record decisions with comments.
              </p>
              {status !== existingArticle?.status ? (
                <button
                  type="button"
                  disabled={saving || submittingReview || uploadingImage}
                  onClick={() => void submitWithStatus(status)}
                  className="mt-2 w-full cursor-pointer rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Saving..." : `Save as ${status.replace("_", " ")}`}
                </button>
              ) : null}
            </div>

            {status === "scheduled" ? (
              <div>
                <label htmlFor="scheduled-at" className="block text-xs font-medium text-gray-700">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    Scheduled Publication Time
                  </span>
                </label>
                <input
                  id="scheduled-at"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="article-category" className="block text-xs font-medium text-gray-700">
                Category
              </label>
              <select
                id="article-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              >
                <option value="">Uncategorized</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Tags per website */}
            <div>
              <label className="block text-xs font-medium text-gray-700">
                <span className="inline-flex items-center gap-1">
                  <Tag className="h-3.5 w-3.5 text-gray-500" />
                  Tags ({currentWebsite?.name || "Selected Website"})
                </span>
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {availableTags.length === 0 ? (
                  <p className="text-xs text-gray-400">No tags yet for this website.</p>
                ) : (
                  availableTags.map((tag) => {
                    const selected = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? "bg-gray-900 text-white"
                            : "border border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        {tag.name}
                      </button>
                    );
                  })
                )}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={quickTagName}
                  onChange={(e) => setQuickTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickAddTag();
                    }
                  }}
                  placeholder="Quick add tag..."
                  className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-xs text-gray-900 focus:border-gray-900 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={addingTag || !quickTagName.trim()}
                  onClick={() => void handleQuickAddTag()}
                  className="inline-flex items-center rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="article-author" className="block text-xs font-medium text-gray-700">
                Author Name
              </label>
              <input
                id="article-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="published-at" className="block text-xs font-medium text-gray-700">
                Publication Date
              </label>
              <input
                id="published-at"
                type="date"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </section>

          {existingArticle ? (
            <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-gray-900">Editorial Review</h2>
                {latestApproval ? (
                  <span className="text-[11px] font-medium capitalize text-gray-500">
                    Last: {latestApproval.decision.replace("_", " ")}
                  </span>
                ) : null}
              </div>

              {latestApproval ? (
                <div className="rounded-md border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600 space-y-1">
                  <p className="font-medium text-gray-800 capitalize">
                    {latestApproval.decision.replace("_", " ")} ·{" "}
                    {formatDateTime(latestApproval.reviewed_at)}
                  </p>
                  {latestApproval.comments ? (
                    <p className="text-gray-600">{latestApproval.comments}</p>
                  ) : null}
                </div>
              ) : null}

              {canApprove ? (
                <>
                  {reviewError ? (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {reviewError}
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="reviewer-comments"
                      className="block text-xs font-medium text-gray-700"
                    >
                      Reviewer Comments (optional)
                    </label>
                    <textarea
                      id="reviewer-comments"
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Add editorial feedback or rejection reason..."
                      className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-gray-900 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        submittingReview ||
                        saving ||
                        (existingArticle.status === "approved" &&
                          latestApproval?.decision === "approved")
                      }
                      onClick={() => void handleReviewDecision("approved")}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>
                        {activeReviewDecision === "approved" ? "Approving..." : "Approve"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        submittingReview ||
                        saving ||
                        (existingArticle.status === "changes_requested" &&
                          latestApproval?.decision === "changes_requested")
                      }
                      onClick={() => void handleReviewDecision("changes_requested")}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-medium text-orange-800 hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <MessageSquareWarning className="h-3.5 w-3.5" />
                      <span>
                        {activeReviewDecision === "changes_requested"
                          ? "Submitting..."
                          : "Changes"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        submittingReview ||
                        saving ||
                        (existingArticle.status === "rejected" &&
                          latestApproval?.decision === "rejected")
                      }
                      onClick={() => void handleReviewDecision("rejected")}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>
                        {activeReviewDecision === "rejected" ? "Rejecting..." : "Reject"}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-500">
                  Only authorized reviewers can submit approval decisions.
                </p>
              )}
            </section>
          ) : null}

          {/* Featured Image */}
          <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">Featured Image</h2>
              <button
                type="button"
                onClick={() => setShowMediaPicker("featured")}
                className="inline-flex items-center gap-1 text-xs font-medium text-gray-700 hover:text-gray-900 hover:underline"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Media Library</span>
              </button>
            </div>

            {featuredImage ? (
              <div className="relative overflow-hidden rounded-md border border-gray-200 bg-gray-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={featuredImage}
                  alt={imageAlt || title || "Featured image preview"}
                  className="h-40 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setFeaturedImage("")}
                  className="absolute right-2 top-2 rounded-md bg-white/90 p-1 text-gray-700 shadow-sm hover:bg-white"
                  title="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center hover:bg-gray-100">
                <ImagePlus className="h-6 w-6 text-gray-400" />
                <span className="mt-2 text-xs font-medium text-gray-700">
                  {uploadingImage ? "Uploading to Supabase Storage..." : "Upload featured image"}
                </span>
                <span className="mt-0.5 text-[11px] text-gray-500">
                  PNG, JPG, WebP, AVIF up to 5 MB
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingImage}
                  onChange={(e) => void handleImageFile(e)}
                  className="sr-only"
                />
              </label>
            )}

            <div>
              <label htmlFor="image-url" className="block text-xs font-medium text-gray-700">
                Image URL
              </label>
              <input
                id="image-url"
                type="url"
                value={featuredImage}
                onChange={(e) => setFeaturedImage(e.target.value)}
                placeholder="https://..."
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="image-alt" className="block text-xs font-medium text-gray-700">
                Image Alt Text
              </label>
              <input
                id="image-alt"
                type="text"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                placeholder="Describe the image for accessibility & SEO"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </section>
        </div>
      </div>

      {/* Article Preview Modal */}
      {showPreview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Article Preview</h3>
                <p className="text-xs text-gray-500">
                  {currentWebsite?.name} · /{slug || "slug"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* SERP Preview */}
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Search Engine Preview
                </p>
                <p className="mt-1 text-base font-medium text-blue-700">
                  {seoTitle || title || "Article Title"}
                </p>
                <p className="text-xs text-emerald-700">
                  {canonicalUrl ||
                    `https://${currentWebsite?.primary_domain || "example.com"}/articles/${
                      slug || "slug"
                    }`}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  {metaDescription || excerpt || "Meta description preview..."}
                </p>
              </div>

              {/* Rendered Article Preview */}
              <article className="space-y-4">
                <h1 className="text-2xl font-bold text-gray-900">
                  {title || "Untitled Article"}
                </h1>
                <p className="text-xs text-gray-500">
                  By {author || "Editorial Desk"} · {publishedAt}
                </p>
                {featuredImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={featuredImage}
                    alt={imageAlt || title}
                    className="max-h-80 w-full rounded-lg object-cover"
                  />
                ) : null}
                {excerpt ? (
                  <p className="rounded-md border-l-4 border-gray-300 bg-gray-50 px-4 py-2 text-sm italic text-gray-700">
                    {excerpt}
                  </p>
                ) : null}
                <div
                  className="prose prose-sm max-w-none text-gray-800 whitespace-pre-wrap"
                  dangerouslySetInnerHTML={{ __html: content }}
                />
              </article>

              {previewJsonLd ? (
                <details className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-xs">
                  <summary className="cursor-pointer font-semibold text-gray-700">
                    Structured Data JSON-LD Preview
                  </summary>
                  <pre className="mt-2 overflow-x-auto text-[11px] text-gray-700">
                    {JSON.stringify(previewJsonLd, null, 2)}
                  </pre>
                </details>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Media Library Picker Modal */}
      {showMediaPicker ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                Select Image from {currentWebsite?.name || "Website"} Media Library
              </h3>
              <button
                type="button"
                onClick={() => setShowMediaPicker(null)}
                className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <MediaLibraryPanel
              lockedWebsiteId={websiteId}
              onSelectAsset={handleSelectFromMedia}
            />
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete Article"
        description={`Permanently delete "${existingArticle?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Article"
        busy={saving}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
