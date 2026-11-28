"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { Article, ArticleStatus } from "@/lib/types";
import { ArticleTable } from "@/components/ArticleTable";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";

interface ArticlesPanelProps {
  lockedWebsiteId?: string;
  createHref?: string;
  editBasePath?: string;
  initialWebsiteFilter?: string;
}

export function ArticlesPanel({
  lockedWebsiteId,
  createHref = "/articles/new",
  editBasePath,
  initialWebsiteFilter = "all",
}: ArticlesPanelProps) {
  const {
    websites,
    articles,
    loading,
    deleteArticle,
    transitionArticleStatus,
  } = useCms();
  const toast = useToast();

  const [websiteFilter, setWebsiteFilter] = useState<string>(
    lockedWebsiteId || initialWebsiteFilter
  );
  const [statusFilter, setStatusFilter] = useState<"all" | ArticleStatus>("all");
  const [query, setQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState(false);

  const effectiveWebsiteFilter = lockedWebsiteId || websiteFilter;

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...articles]
      .filter((item) => {
        if (effectiveWebsiteFilter !== "all" && item.website_id !== effectiveWebsiteFilter) {
          return false;
        }
        if (statusFilter !== "all" && item.status !== statusFilter) return false;
        if (q) {
          const matchesTitle = item.title.toLowerCase().includes(q);
          const matchesSlug = item.slug.toLowerCase().includes(q);
          const matchesAuthor = (item.author || "").toLowerCase().includes(q);
          if (!matchesTitle && !matchesSlug && !matchesAuthor) return false;
        }
        return true;
      })
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }, [articles, effectiveWebsiteFilter, statusFilter, query]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteArticle(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete article.");
    } finally {
      setDeleting(false);
    }
  };

  const handleTogglePublish = async (article: Article) => {
    const nextStatus: ArticleStatus =
      article.status === "published" ? "draft" : "published";
    try {
      await transitionArticleStatus({
        articleId: article.id,
        nextStatus,
      });
      toast.success(
        nextStatus === "published"
          ? `Published "${article.title}".`
          : `Unpublished "${article.title}" back to draft.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update article status.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          className={`grid flex-1 grid-cols-1 gap-3 ${
            lockedWebsiteId ? "sm:grid-cols-2" : "sm:grid-cols-3"
          }`}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by article title, slug, or author..."
              className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>

          {!lockedWebsiteId ? (
            <select
              aria-label="Filter by website"
              value={websiteFilter}
              onChange={(e) => setWebsiteFilter(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-gray-900 focus:outline-none"
            >
              <option value="all">All Websites</option>
              {websites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          ) : null}

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | ArticleStatus)}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="pending_review">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="scheduled">Scheduled</option>
            <option value="changes_requested">Changes Requested</option>
            <option value="rejected">Rejected</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <Link
          href={createHref}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Article</span>
        </Link>
      </div>

      <ArticleTable
        articles={filteredArticles}
        loading={loading}
        hideWebsiteColumn={Boolean(lockedWebsiteId)}
        editBasePath={editBasePath}
        createHref={createHref}
        pageSize={10}
        emptyMessage="No articles match your current filters."
        onDelete={(article) => setDeleteTarget(article)}
        onTogglePublish={(article) => void handleTogglePublish(article)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Article"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Article"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
