"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ApprovalRecord,
  Article,
  ArticleInput,
  ArticleStatus,
  Category,
  CmsSettings,
  MediaAsset,
  PublishingLog,
  UserProfile,
  Website,
  WebsiteDomain,
  WebsiteMembership,
  WebsiteSettingsPayload,
  WebsiteSettingsRecord,
  WebsiteTag,
} from "./types";
import { slugify } from "./utils";

interface ArticleTagRow {
  article_id: string;
  tag_id: string;
  website_id: string;
}

interface CmsContextValue {
  websites: Website[];
  websiteDomains: WebsiteDomain[];
  websiteSettings: WebsiteSettingsRecord[];
  categories: Category[];
  tags: WebsiteTag[];
  articles: Article[];
  mediaAssets: MediaAsset[];
  approvals: ApprovalRecord[];
  publishingLogs: PublishingLog[];
  settings: CmsSettings;
  userEmail: string | null;
  userId: string | null;
  profile: UserProfile | null;
  memberships: WebsiteMembership[];
  loading: boolean;
  error: string | null;
  canManageAnyWebsite: boolean;
  canManageWebsite: (websiteId: string) => boolean;
  canApproveWebsite: (websiteId: string) => boolean;
  refresh: () => Promise<void>;
  getWebsiteById: (id: string) => Website | undefined;
  getDomainsByWebsite: (websiteId: string) => WebsiteDomain[];
  getSettingsByWebsite: (websiteId: string) => WebsiteSettingsPayload;
  getCategoryById: (id: string) => Category | undefined;
  getCategoriesByWebsite: (websiteId: string) => Category[];
  getTagsByWebsite: (websiteId: string) => WebsiteTag[];
  getTagsForArticle: (articleId: string) => WebsiteTag[];
  getTagIdsForArticle: (articleId: string) => string[];
  getMediaByWebsite: (websiteId: string) => MediaAsset[];
  getArticleById: (id: string) => Article | undefined;
  getArticlesByWebsite: (websiteId: string) => Article[];
  createArticle: (input: ArticleInput) => Promise<Article>;
  updateArticle: (id: string, input: ArticleInput) => Promise<Article>;
  deleteArticle: (id: string) => Promise<void>;
  transitionArticleStatus: (params: {
    articleId: string;
    nextStatus: ArticleStatus;
    scheduledAt?: string | null;
    comment?: string | null;
  }) => Promise<Article>;
  toggleWebsiteActive: (id: string) => Promise<void>;
  updateWebsiteDetails: (
    id: string,
    updates: {
      name?: string;
      primary_domain?: string;
      description?: string | null;
      logo_url?: string | null;
      is_active?: boolean;
    }
  ) => Promise<Website>;
  updateWebsiteSettings: (
    websiteId: string,
    nextSettings: WebsiteSettingsPayload
  ) => Promise<WebsiteSettingsRecord>;
  addCategory: (
    websiteId: string,
    name: string,
    slug: string,
    description?: string | null
  ) => Promise<Category>;
  updateCategory: (
    id: string,
    updates: {
      name?: string;
      slug?: string;
      description?: string | null;
      display_order?: number;
      is_active?: boolean;
    }
  ) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  addTag: (
    websiteId: string,
    name: string,
    slug: string,
    description?: string | null
  ) => Promise<WebsiteTag>;
  updateTag: (
    id: string,
    updates: {
      name?: string;
      slug?: string;
      description?: string | null;
      is_active?: boolean;
    }
  ) => Promise<WebsiteTag>;
  deleteTag: (id: string) => Promise<void>;
  uploadMediaAsset: (
    file: File,
    websiteId: string,
    altText?: string | null
  ) => Promise<MediaAsset>;
  updateMediaAsset: (
    id: string,
    updates: { alt_text?: string | null; caption?: string | null; file_name?: string }
  ) => Promise<MediaAsset>;
  deleteMediaAsset: (asset: MediaAsset) => Promise<void>;
  uploadFeaturedImage: (
    file: File,
    websiteId: string,
    altText?: string | null
  ) => Promise<string>;
  updateSettings: (next: Partial<CmsSettings>) => void;
  signOut: () => Promise<void>;
}

const SETTINGS_STORAGE_KEY = "central_cms_preferences_v1";

const DEFAULT_SETTINGS: CmsSettings = {
  defaultAuthor: "Editorial Desk",
  autoSlug: true,
};

const CmsContext = createContext<CmsContextValue | null>(null);

export function CmsProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);

  const [websites, setWebsites] = useState<Website[]>([]);
  const [websiteDomains, setWebsiteDomains] = useState<WebsiteDomain[]>([]);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettingsRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<WebsiteTag[]>([]);
  const [articleTagRows, setArticleTagRows] = useState<ArticleTagRow[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [publishingLogs, setPublishingLogs] = useState<PublishingLog[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<WebsiteMembership[]>([]);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [settings, setSettings] = useState<CmsSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CmsSettings>;
        setSettings({ ...DEFAULT_SETTINGS, ...parsed });
      }
    } catch {
      // Ignore invalid local preferences
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setUserId(null);
        setUserEmail(null);
        setProfile(null);
        setMemberships([]);
        setWebsites([]);
        setWebsiteDomains([]);
        setWebsiteSettings([]);
        setCategories([]);
        setTags([]);
        setArticleTagRows([]);
        setArticles([]);
        setMediaAssets([]);
        setApprovals([]);
        setPublishingLogs([]);
        setLoading(false);
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email ?? null);

      const [
        profileRes,
        membershipsRes,
        websitesRes,
        domainsRes,
        settingsRes,
        categoriesRes,
        tagsRes,
        articleTagsRes,
        articlesRes,
        mediaRes,
        approvalsRes,
        logsRes,
      ] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("id, full_name, role, is_active")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("website_memberships")
          .select("id, user_id, website_id, role, is_active")
          .eq("user_id", user.id)
          .eq("is_active", true),
        supabase.from("websites").select("*").order("name", { ascending: true }),
        supabase
          .from("website_domains")
          .select("*")
          .order("is_primary", { ascending: false }),
        supabase.from("website_settings").select("*"),
        supabase
          .from("website_categories")
          .select("*")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("website_tags")
          .select("*")
          .order("name", { ascending: true }),
        supabase.from("article_tags").select("article_id, tag_id, website_id"),
        supabase
          .from("articles")
          .select("*")
          .order("updated_at", { ascending: false }),
        supabase
          .from("media_assets")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("approvals")
          .select("*")
          .order("reviewed_at", { ascending: false })
          .limit(100),
        supabase
          .from("publishing_logs")
          .select("*")
          .order("attempted_at", { ascending: false })
          .limit(100),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (membershipsRes.error) throw membershipsRes.error;
      if (websitesRes.error) throw websitesRes.error;
      if (categoriesRes.error) throw categoriesRes.error;
      if (articlesRes.error) throw articlesRes.error;

      setProfile((profileRes.data as UserProfile | null) ?? null);
      setMemberships((membershipsRes.data as WebsiteMembership[]) ?? []);
      setWebsites((websitesRes.data as Website[]) ?? []);
      setWebsiteDomains((domainsRes.data as WebsiteDomain[]) ?? []);
      setWebsiteSettings((settingsRes.data as WebsiteSettingsRecord[]) ?? []);
      setCategories((categoriesRes.data as Category[]) ?? []);
      setTags((tagsRes.data as WebsiteTag[]) ?? []);
      setArticleTagRows((articleTagsRes.data as ArticleTagRow[]) ?? []);
      setArticles((articlesRes.data as Article[]) ?? []);
      setMediaAssets((mediaRes.data as MediaAsset[]) ?? []);
      setApprovals((approvalsRes.data as ApprovalRecord[]) ?? []);
      setPublishingLogs((logsRes.data as PublishingLog[]) ?? []);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load CMS data from Supabase.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void refresh();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void refresh();
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [refresh, supabase]);

  const canManageWebsite = useCallback(
    (websiteId: string) => {
      if (!profile?.is_active) return false;
      if (profile.role === "super_admin") return true;
      return memberships.some(
        (m) =>
          m.website_id === websiteId &&
          m.is_active &&
          (m.role === "admin" || m.role === "editor")
      );
    },
    [memberships, profile]
  );

  const canApproveWebsite = useCallback(
    (websiteId: string) => {
      if (!profile?.is_active) return false;
      if (profile.role === "super_admin") return true;
      return memberships.some(
        (m) =>
          m.website_id === websiteId &&
          m.is_active &&
          (m.role === "admin" || m.role === "reviewer")
      );
    },
    [memberships, profile]
  );

  const canManageAnyWebsite = useMemo(() => {
    if (!profile?.is_active) return false;
    if (profile.role === "super_admin") return true;
    return memberships.some(
      (m) => m.is_active && (m.role === "admin" || m.role === "editor")
    );
  }, [memberships, profile]);

  const value = useMemo<CmsContextValue>(() => {
    const getWebsiteById = (id: string) => websites.find((w) => w.id === id);
    const getDomainsByWebsite = (websiteId: string) =>
      websiteDomains.filter((d) => d.website_id === websiteId);
    const getSettingsByWebsite = (websiteId: string): WebsiteSettingsPayload => {
      const rec = websiteSettings.find((s) => s.website_id === websiteId);
      return rec?.settings ?? {};
    };
    const getCategoryById = (id: string) => categories.find((c) => c.id === id);
    const getCategoriesByWebsite = (websiteId: string) =>
      categories.filter((c) => c.website_id === websiteId);
    const getTagsByWebsite = (websiteId: string) =>
      tags.filter((t) => t.website_id === websiteId);
    const getTagIdsForArticle = (articleId: string) =>
      articleTagRows.filter((r) => r.article_id === articleId).map((r) => r.tag_id);
    const getTagsForArticle = (articleId: string) => {
      const ids = new Set(getTagIdsForArticle(articleId));
      return tags.filter((t) => ids.has(t.id));
    };
    const getMediaByWebsite = (websiteId: string) =>
      mediaAssets.filter((m) => m.website_id === websiteId);
    const getArticleById = (id: string) => articles.find((a) => a.id === id);
    const getArticlesByWebsite = (websiteId: string) =>
      articles.filter((a) => a.website_id === websiteId);

    const syncArticleTags = async (
      articleId: string,
      websiteId: string,
      tagIds: string[]
    ) => {
      const validWebsiteTagIds = new Set(
        tags.filter((t) => t.website_id === websiteId).map((t) => t.id)
      );
      const uniqueIds = Array.from(
        new Set(tagIds.filter((tid) => validWebsiteTagIds.has(tid)))
      );

      const { error: delError } = await supabase
        .from("article_tags")
        .delete()
        .eq("article_id", articleId);
      if (delError) throw new Error(delError.message);

      if (uniqueIds.length > 0) {
        const rows = uniqueIds.map((tagId) => ({
          article_id: articleId,
          tag_id: tagId,
          website_id: websiteId,
        }));
        const { error: insError } = await supabase.from("article_tags").insert(rows);
        if (insError) throw new Error(insError.message);
        setArticleTagRows((prev) => [
          ...prev.filter((r) => r.article_id !== articleId),
          ...rows,
        ]);
      } else {
        setArticleTagRows((prev) => prev.filter((r) => r.article_id !== articleId));
      }
    };

    const recordPublishingLog = async (
      articleId: string,
      websiteId: string,
      action: "publish" | "update" | "unpublish" | "schedule",
      details: Record<string, unknown> = {}
    ) => {
      const now = new Date().toISOString();
      const { data, error: logError } = await supabase
        .from("publishing_logs")
        .insert({
          article_id: articleId,
          website_id: websiteId,
          action,
          status: "success",
          idempotency_key: `${articleId}:${action}:${Date.now()}`,
          response_details: details,
          attempted_at: now,
          completed_at: now,
        })
        .select("*")
        .single();
      if (!logError && data) {
        setPublishingLogs((prev) => [data as PublishingLog, ...prev]);
      }
    };

    const createArticle = async (input: ArticleInput): Promise<Article> => {
      if (
        input.status === "approved" ||
        input.status === "rejected" ||
        input.status === "changes_requested"
      ) {
        throw new Error(
          "Approval decisions must be submitted through Editorial Review after article creation."
        );
      }

      const payload = {
        website_id: input.website_id,
        category_id: input.category_id || null,
        title: input.title,
        slug: input.slug,
        excerpt: input.excerpt || null,
        content: input.content,
        featured_image: input.featured_image || null,
        image_alt: input.image_alt || null,
        author: input.author || null,
        seo_title: input.seo_title || null,
        meta_description: input.meta_description || null,
        canonical_url: input.canonical_url || null,
        og_title: input.og_title || null,
        og_description: input.og_description || null,
        og_image: input.og_image || null,
        twitter_title: input.twitter_title || null,
        twitter_description: input.twitter_description || null,
        structured_data: input.structured_data ?? {},
        allow_indexing: input.allow_indexing ?? true,
        include_in_sitemap: input.include_in_sitemap ?? true,
        status: input.status,
        scheduled_at: input.scheduled_at || null,
        published_at:
          input.status === "published"
            ? input.published_at || new Date().toISOString()
            : input.published_at || null,
      };

      const { data, error: insertError } = await supabase
        .from("articles")
        .insert(payload)
        .select("*")
        .single();

      if (insertError) throw new Error(insertError.message);
      const created = data as Article;

      if (input.tag_ids) {
        await syncArticleTags(created.id, created.website_id, input.tag_ids);
      }

      if (created.status === "published" || created.status === "scheduled") {
        await recordPublishingLog(
          created.id,
          created.website_id,
          created.status === "scheduled" ? "schedule" : "publish",
          { title: created.title, slug: created.slug }
        );
      }

      setArticles((prev) => [created, ...prev]);
      return created;
    };

    const updateArticle = async (id: string, input: ArticleInput): Promise<Article> => {
      const previous = articles.find((a) => a.id === id);
      if (
        (input.status === "approved" ||
          input.status === "rejected" ||
          input.status === "changes_requested") &&
        previous?.status !== input.status
      ) {
        throw new Error(
          "Use the Editorial Review Approve, Changes, or Reject buttons to submit an approval decision."
        );
      }
      const payload = {
        website_id: input.website_id,
        category_id: input.category_id || null,
        title: input.title,
        slug: input.slug,
        excerpt: input.excerpt || null,
        content: input.content,
        featured_image: input.featured_image || null,
        image_alt: input.image_alt || null,
        author: input.author || null,
        seo_title: input.seo_title || null,
        meta_description: input.meta_description || null,
        canonical_url: input.canonical_url || null,
        og_title: input.og_title || null,
        og_description: input.og_description || null,
        og_image: input.og_image || null,
        twitter_title: input.twitter_title || null,
        twitter_description: input.twitter_description || null,
        structured_data: input.structured_data ?? {},
        allow_indexing: input.allow_indexing ?? true,
        include_in_sitemap: input.include_in_sitemap ?? true,
        status: input.status,
        scheduled_at: input.scheduled_at || null,
        published_at:
          input.status === "published"
            ? input.published_at || previous?.published_at || new Date().toISOString()
            : input.published_at || null,
        updated_at: new Date().toISOString(),
      };

      const { data, error: updateError } = await supabase
        .from("articles")
        .update(payload)
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as Article;

      if (input.tag_ids) {
        await syncArticleTags(updated.id, updated.website_id, input.tag_ids);
      }

      if (previous?.status !== "published" && updated.status === "published") {
        await recordPublishingLog(updated.id, updated.website_id, "publish", {
          title: updated.title,
        });
      } else if (previous?.status === "published" && updated.status === "published") {
        await recordPublishingLog(updated.id, updated.website_id, "update", {
          title: updated.title,
        });
      } else if (previous?.status === "published" && updated.status !== "published") {
        await recordPublishingLog(updated.id, updated.website_id, "unpublish", {
          next_status: updated.status,
        });
      } else if (updated.status === "scheduled" && previous?.status !== "scheduled") {
        await recordPublishingLog(updated.id, updated.website_id, "schedule", {
          scheduled_at: updated.scheduled_at,
        });
      }

      setArticles((prev) => prev.map((item) => (item.id === id ? updated : item)));
      return updated;
    };

    const deleteArticle = async (id: string): Promise<void> => {
      const { error: deleteError } = await supabase
        .from("articles")
        .delete()
        .eq("id", id);

      if (deleteError) throw new Error(deleteError.message);
      setArticles((prev) => prev.filter((item) => item.id !== id));
      setArticleTagRows((prev) => prev.filter((r) => r.article_id !== id));
    };

    const transitionArticleStatus = async ({
      articleId,
      nextStatus,
      scheduledAt,
      comment,
    }: {
      articleId: string;
      nextStatus: ArticleStatus;
      scheduledAt?: string | null;
      comment?: string | null;
    }): Promise<Article> => {
      let target = articles.find((a) => a.id === articleId);
      if (!target) {
        const { data: fetchedTarget, error: fetchError } = await supabase
          .from("articles")
          .select("*")
          .eq("id", articleId)
          .maybeSingle();
        if (fetchError) throw new Error(fetchError.message);
        if (fetchedTarget) {
          target = fetchedTarget as Article;
        }
      }
      if (!target) throw new Error("Article not found.");

      let activeUserId = userId;
      if (!activeUserId) {
        const {
          data: { user: authUser },
          error: authError,
        } = await supabase.auth.getUser();
        if (authError) {
          throw new Error(authError.message || "Authentication check failed.");
        }
        activeUserId = authUser?.id ?? null;
      }
      if (!activeUserId) {
        throw new Error("You must be signed in to update article workflow status.");
      }

      const isReviewDecision =
        nextStatus === "approved" ||
        nextStatus === "rejected" ||
        nextStatus === "changes_requested";

      if (isReviewDecision && !canApproveWebsite(target.website_id)) {
        const { data: liveProfile, error: profileErr } = await supabase
          .from("user_profiles")
          .select("role, is_active")
          .eq("id", activeUserId)
          .maybeSingle();

        let authorized =
          !profileErr && Boolean(liveProfile?.is_active) && liveProfile?.role === "super_admin";

        if (!authorized && !profileErr && liveProfile?.is_active) {
          const { data: liveMembership } = await supabase
            .from("website_memberships")
            .select("id")
            .eq("user_id", activeUserId)
            .eq("website_id", target.website_id)
            .eq("is_active", true)
            .in("role", ["admin", "reviewer"])
            .limit(1);
          authorized = Boolean(liveMembership && liveMembership.length > 0);
        }

        if (!authorized) {
          throw new Error(
            "Forbidden: only authorized reviewers can submit approval decisions."
          );
        }
      }

      const now = new Date().toISOString();
      const trimmedComment = comment?.trim() || null;
      let insertedApproval: ApprovalRecord | null = null;

      if (isReviewDecision) {
        const [{ data: liveArticle, error: liveErr }, { data: latestApproval, error: latestErr }] =
          await Promise.all([
            supabase
              .from("articles")
              .select("id, status")
              .eq("id", articleId)
              .maybeSingle(),
            supabase
              .from("approvals")
              .select("id, reviewer_id, decision, comments, reviewed_at")
              .eq("article_id", articleId)
              .order("reviewed_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
          ]);

        if (liveErr) throw new Error(liveErr.message);
        if (!liveArticle) throw new Error("Article not found.");
        if (latestErr) throw new Error(latestErr.message);

        if (
          liveArticle.status === nextStatus &&
          latestApproval?.decision === nextStatus
        ) {
          throw new Error(
            `This article already has an active "${nextStatus.replace("_", " ")}" decision.`
          );
        }

        const { data: approvalData, error: approvalError } = await supabase
          .from("approvals")
          .insert({
            article_id: articleId,
            reviewer_id: activeUserId,
            decision: nextStatus,
            comments: trimmedComment,
            reviewed_at: now,
          })
          .select("*")
          .single();

        if (approvalError) {
          const detailParts = [
            approvalError.message,
            approvalError.details,
            approvalError.hint,
          ].filter(Boolean);
          throw new Error(
            detailParts.join(" — ") || "Failed to insert approval record."
          );
        }
        if (!approvalData?.id) {
          throw new Error(
            "Approval record was not confirmed by Supabase (no record returned)."
          );
        }
        insertedApproval = approvalData as ApprovalRecord;
      }

      const updatePayload: Record<string, unknown> = {
        status: nextStatus,
        updated_at: now,
      };

      if (nextStatus === "published") {
        updatePayload.published_at = target.published_at || now;
        updatePayload.scheduled_at = null;
      } else if (nextStatus === "scheduled") {
        if (!scheduledAt) {
          throw new Error("A scheduled publication date and time is required.");
        }
        updatePayload.scheduled_at = scheduledAt;
      } else if (nextStatus === "draft") {
        updatePayload.scheduled_at = null;
      }

      const { data, error: updateError } = await supabase
        .from("articles")
        .update(updatePayload)
        .eq("id", articleId)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as Article | null;
      if (!updated || updated.id !== articleId || updated.status !== nextStatus) {
        throw new Error(
          `Article status update was not confirmed (expected "${nextStatus}", got "${
            updated?.status ?? "none"
          }").`
        );
      }

      if (insertedApproval) {
        const confirmedApproval = insertedApproval;
        setApprovals((prev) => [confirmedApproval, ...prev]);
      }

      if (nextStatus === "published") {
        await recordPublishingLog(articleId, target.website_id, "publish", {
          from_status: target.status,
          comment: trimmedComment,
        });
      } else if (nextStatus === "scheduled") {
        await recordPublishingLog(articleId, target.website_id, "schedule", {
          scheduled_at: scheduledAt,
        });
      } else if (target.status === "published") {
        await recordPublishingLog(articleId, target.website_id, "unpublish", {
          to_status: nextStatus,
        });
      }

      setArticles((prev) => prev.map((a) => (a.id === articleId ? updated : a)));
      return updated;
    };

    const toggleWebsiteActive = async (id: string): Promise<void> => {
      const target = websites.find((w) => w.id === id);
      if (!target) return;

      const { data, error: updateError } = await supabase
        .from("websites")
        .update({
          is_active: !target.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as Website;
      setWebsites((prev) => prev.map((site) => (site.id === id ? updated : site)));
    };

    const updateWebsiteDetails = async (
      id: string,
      updates: {
        name?: string;
        primary_domain?: string;
        description?: string | null;
        logo_url?: string | null;
        is_active?: boolean;
      }
    ): Promise<Website> => {
      const { data, error: updateError } = await supabase
        .from("websites")
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as Website;
      setWebsites((prev) => prev.map((site) => (site.id === id ? updated : site)));
      return updated;
    };

    const updateWebsiteSettings = async (
      websiteId: string,
      nextSettings: WebsiteSettingsPayload
    ): Promise<WebsiteSettingsRecord> => {
      const { data, error: upsertError } = await supabase
        .from("website_settings")
        .upsert(
          {
            website_id: websiteId,
            settings: nextSettings,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "website_id" }
        )
        .select("*")
        .single();

      if (upsertError) throw new Error(upsertError.message);
      const saved = data as WebsiteSettingsRecord;
      setWebsiteSettings((prev) => {
        const exists = prev.some((s) => s.website_id === websiteId);
        return exists
          ? prev.map((s) => (s.website_id === websiteId ? saved : s))
          : [...prev, saved];
      });
      return saved;
    };

    const addCategory = async (
      websiteId: string,
      name: string,
      slug: string,
      description?: string | null
    ): Promise<Category> => {
      const nextOrder =
        categories.filter((c) => c.website_id === websiteId).length + 1;

      const { data, error: insertError } = await supabase
        .from("website_categories")
        .insert({
          website_id: websiteId,
          name: name.trim(),
          slug: slug.trim(),
          description: description?.trim() || null,
          display_order: nextOrder,
          is_active: true,
        })
        .select("*")
        .single();

      if (insertError) throw new Error(insertError.message);
      const created = data as Category;
      setCategories((prev) => [...prev, created]);
      return created;
    };

    const updateCategory = async (
      id: string,
      updates: {
        name?: string;
        slug?: string;
        description?: string | null;
        display_order?: number;
        is_active?: boolean;
      }
    ): Promise<Category> => {
      const { data, error: updateError } = await supabase
        .from("website_categories")
        .update(updates)
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as Category;
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
      return updated;
    };

    const deleteCategory = async (id: string): Promise<void> => {
      const { error: deleteError } = await supabase
        .from("website_categories")
        .delete()
        .eq("id", id);

      if (deleteError) throw new Error(deleteError.message);
      setCategories((prev) => prev.filter((cat) => cat.id !== id));
    };

    const addTag = async (
      websiteId: string,
      name: string,
      slug: string,
      description?: string | null
    ): Promise<WebsiteTag> => {
      const { data, error: insertError } = await supabase
        .from("website_tags")
        .insert({
          website_id: websiteId,
          name: name.trim(),
          slug: slug.trim(),
          description: description?.trim() || null,
          is_active: true,
        })
        .select("*")
        .single();

      if (insertError) throw new Error(insertError.message);
      const created = data as WebsiteTag;
      setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      return created;
    };

    const updateTag = async (
      id: string,
      updates: {
        name?: string;
        slug?: string;
        description?: string | null;
        is_active?: boolean;
      }
    ): Promise<WebsiteTag> => {
      const { data, error: updateError } = await supabase
        .from("website_tags")
        .update(updates)
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as WebsiteTag;
      setTags((prev) => prev.map((t) => (t.id === id ? updated : t)));
      return updated;
    };

    const deleteTag = async (id: string): Promise<void> => {
      const { error: deleteError } = await supabase
        .from("website_tags")
        .delete()
        .eq("id", id);

      if (deleteError) throw new Error(deleteError.message);
      setTags((prev) => prev.filter((t) => t.id !== id));
      setArticleTagRows((prev) => prev.filter((r) => r.tag_id !== id));
    };

    const uploadMediaAsset = async (
      file: File,
      websiteId: string,
      altText?: string | null
    ): Promise<MediaAsset> => {
      const bucket =
        process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "article-images";
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const base = slugify(file.name.replace(/\.[^.]+$/, "")) || "image";
      const filePath = `${websiteId}/${Date.now()}-${base}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) throw new Error(uploadError.message);

      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(filePath);

      const { data: assetData, error: assetError } = await supabase
        .from("media_assets")
        .insert({
          website_id: websiteId,
          file_name: file.name,
          storage_path: filePath,
          public_url: urlData.publicUrl,
          mime_type: file.type || null,
          file_size: file.size,
          alt_text: altText?.trim() || null,
          uploaded_by: userId,
        })
        .select("*")
        .single();

      if (assetError) throw new Error(assetError.message);
      const created = assetData as MediaAsset;
      setMediaAssets((prev) => [created, ...prev]);
      return created;
    };

    const updateMediaAsset = async (
      id: string,
      updates: { alt_text?: string | null; caption?: string | null; file_name?: string }
    ): Promise<MediaAsset> => {
      const { data, error: updateError } = await supabase
        .from("media_assets")
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);
      const updated = data as MediaAsset;
      setMediaAssets((prev) => prev.map((m) => (m.id === id ? updated : m)));
      return updated;
    };

    const deleteMediaAsset = async (asset: MediaAsset): Promise<void> => {
      const bucket =
        process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "article-images";

      const { error: storageError } = await supabase.storage
        .from(bucket)
        .remove([asset.storage_path]);
      if (storageError) throw new Error(storageError.message);

      const { error: deleteError } = await supabase
        .from("media_assets")
        .delete()
        .eq("id", asset.id);
      if (deleteError) throw new Error(deleteError.message);

      setMediaAssets((prev) => prev.filter((m) => m.id !== asset.id));
    };

    const uploadFeaturedImage = async (
      file: File,
      websiteId: string,
      altText?: string | null
    ): Promise<string> => {
      const asset = await uploadMediaAsset(file, websiteId, altText);
      return asset.public_url;
    };

    const updateSettings = (next: Partial<CmsSettings>) => {
      setSettings((prev) => {
        const merged = { ...prev, ...next };
        try {
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // Ignore storage errors
        }
        return merged;
      });
    };

    const signOut = async () => {
      try {
        await fetch("/auth/signout", { method: "POST" });
      } catch {
        // Proceed with client-side sign-out even if the network request fails.
      }
      await supabase.auth.signOut();
      setUserId(null);
      setUserEmail(null);
      setProfile(null);
      setMemberships([]);
      window.location.replace("/login");
    };

    return {
      websites,
      websiteDomains,
      websiteSettings,
      categories,
      tags,
      articles,
      mediaAssets,
      approvals,
      publishingLogs,
      settings,
      userEmail,
      userId,
      profile,
      memberships,
      loading,
      error,
      canManageAnyWebsite,
      canManageWebsite,
      canApproveWebsite,
      refresh,
      getWebsiteById,
      getDomainsByWebsite,
      getSettingsByWebsite,
      getCategoryById,
      getCategoriesByWebsite,
      getTagsByWebsite,
      getTagsForArticle,
      getTagIdsForArticle,
      getMediaByWebsite,
      getArticleById,
      getArticlesByWebsite,
      createArticle,
      updateArticle,
      deleteArticle,
      transitionArticleStatus,
      toggleWebsiteActive,
      updateWebsiteDetails,
      updateWebsiteSettings,
      addCategory,
      updateCategory,
      deleteCategory,
      addTag,
      updateTag,
      deleteTag,
      uploadMediaAsset,
      updateMediaAsset,
      deleteMediaAsset,
      uploadFeaturedImage,
      updateSettings,
      signOut,
    };
  }, [
    websites,
    websiteDomains,
    websiteSettings,
    categories,
    tags,
    articleTagRows,
    articles,
    mediaAssets,
    approvals,
    publishingLogs,
    settings,
    userEmail,
    userId,
    profile,
    memberships,
    loading,
    error,
    canManageAnyWebsite,
    canManageWebsite,
    canApproveWebsite,
    refresh,
    supabase,
  ]);

  return <CmsContext.Provider value={value}>{children}</CmsContext.Provider>;
}

export function useCms(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (!ctx) {
    throw new Error("useCms must be used within CmsProvider");
  }
  return ctx;
}
