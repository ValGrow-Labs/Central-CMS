"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileEdit,
  FileText,
  Globe,
} from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { Article } from "@/lib/types";
import { StatCard } from "@/components/StatCard";
import { ArticleTable } from "@/components/ArticleTable";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WebsiteStatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";
import {
  formatDateTime,
  getWebsiteDashboardPath,
  getWebsiteInitials,
} from "@/lib/utils";

export default function DashboardPage() {
  const {
    websites,
    articles,
    publishingLogs,
    approvals,
    loading,
    deleteArticle,
    transitionArticleStatus,
  } = useCms();
  const toast = useToast();

  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState(false);

  const totalWebsites = websites.length;
  const totalArticles = articles.length;
  const publishedArticles = articles.filter((a) => a.status === "published").length;
  const draftArticles = articles.filter((a) => a.status === "draft").length;
  const pendingApprovalArticles = articles.filter(
    (a) => a.status === "pending_review"
  ).length;

  const recentArticles = useMemo(
    () =>
      [...articles]
        .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
        .slice(0, 8),
    [articles]
  );

  const recentActivity = useMemo(() => {
    type ActivityItem = {
      id: string;
      label: string;
      detail: string;
      websiteName: string;
      timestamp: string;
      href: string;
    };

    const items: ActivityItem[] = [];

    for (const log of publishingLogs.slice(0, 6)) {
      const site = websites.find((w) => w.id === log.website_id);
      const art = articles.find((a) => a.id === log.article_id);
      items.push({
        id: `log-${log.id}`,
        label: `Publishing · ${log.action}`,
        detail: art?.title || "Article action",
        websiteName: site?.name || "Website",
        timestamp: log.attempted_at,
        href: site && art ? `${getWebsiteDashboardPath(site)}/articles/${art.id}` : "/publishing",
      });
    }

    for (const ap of approvals.slice(0, 6)) {
      const art = articles.find((a) => a.id === ap.article_id);
      const site = art ? websites.find((w) => w.id === art.website_id) : undefined;
      items.push({
        id: `approval-${ap.id}`,
        label: `Review · ${ap.decision.replace("_", " ")}`,
        detail: art?.title || "Article reviewed",
        websiteName: site?.name || "Website",
        timestamp: ap.reviewed_at,
        href: site && art ? `${getWebsiteDashboardPath(site)}/articles/${art.id}` : "/publishing",
      });
    }

    for (const art of recentArticles.slice(0, 6)) {
      const site = websites.find((w) => w.id === art.website_id);
      items.push({
        id: `art-${art.id}`,
        label: `Article · ${art.status.replace("_", " ")}`,
        detail: art.title,
        websiteName: site?.name || "Website",
        timestamp: art.updated_at,
        href: site ? `${getWebsiteDashboardPath(site)}/articles/${art.id}` : `/articles/${art.id}`,
      });
    }

    return items
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
      .slice(0, 8);
  }, [approvals, articles, publishingLogs, recentArticles, websites]);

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
    const nextStatus = article.status === "published" ? "draft" : "published";
    try {
      await transitionArticleStatus({ articleId: article.id, nextStatus });
      toast.success(
        nextStatus === "published"
          ? `Published "${article.title}".`
          : `Unpublished "${article.title}" to draft.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update article status.");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Central CMS Dashboard
          </h1>
          <p className="text-sm text-gray-500">
            Manage content, editorial workflows, media, and SEO independently across all five websites.
          </p>
        </div>
        <Link
          href="/publishing"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-gray-900 hover:underline"
        >
          <span>Open Publishing Queue</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Key Metrics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total Websites"
          value={totalWebsites}
          description={`${websites.filter((w) => w.is_active).length} active sites`}
          icon={Globe}
        />
        <StatCard
          label="Total Articles"
          value={totalArticles}
          description="Across all five websites"
          icon={FileText}
        />
        <StatCard
          label="Published"
          value={publishedArticles}
          description="Live via public API"
          icon={CheckCircle2}
        />
        <StatCard
          label="Drafts"
          value={draftArticles}
          description="In editorial progress"
          icon={FileEdit}
        />
        <StatCard
          label="Pending Approval"
          value={pendingApprovalArticles}
          description="Awaiting editorial sign-off"
          icon={Clock}
        />
      </section>

      {/* Five Individual Website Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Managed Websites</h2>
            <p className="text-xs text-gray-500">
              Select a website to open its isolated editorial and publishing workspace.
            </p>
          </div>
          <Link
            href="/websites"
            className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline"
          >
            All websites &rarr;
          </Link>
        </div>

        {loading && websites.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-48 animate-pulse rounded-lg border border-gray-200 bg-white p-5"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {websites.map((site) => {
              const siteArticles = articles.filter((a) => a.website_id === site.id);
              const pubCount = siteArticles.filter((a) => a.status === "published").length;
              const draftCount = siteArticles.filter((a) => a.status === "draft").length;
              const pendingCount = siteArticles.filter(
                (a) => a.status === "pending_review"
              ).length;
              const dashboardHref = getWebsiteDashboardPath(site);

              return (
                <div
                  key={site.id}
                  className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100 text-xs font-bold text-gray-800">
                          {site.logo_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={site.logo_url}
                              alt={`${site.name} logo`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getWebsiteInitials(site.name)
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-semibold text-gray-900">
                            {site.name}
                          </h3>
                          <a
                            href={`https://${site.primary_domain}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 truncate text-xs text-gray-500 hover:text-gray-800"
                          >
                            <span>{site.primary_domain}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      </div>
                      <WebsiteStatusBadge active={site.is_active} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-md border border-gray-100 bg-gray-50 p-3 text-center">
                      <div>
                        <p className="text-lg font-semibold text-gray-900">
                          {siteArticles.length}
                        </p>
                        <p className="text-[11px] text-gray-500">Total</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-emerald-700">{pubCount}</p>
                        <p className="text-[11px] text-gray-500">Published</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-gray-700">{draftCount}</p>
                        <p className="text-[11px] text-gray-500">Drafts</p>
                      </div>
                    </div>

                    {pendingCount > 0 ? (
                      <p className="text-xs font-medium text-amber-800">
                        {pendingCount} article{pendingCount === 1 ? "" : "s"} pending approval
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-4">
                    <Link
                      href={`${dashboardHref}/articles/new`}
                      className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline"
                    >
                      + New Article
                    </Link>
                    <Link
                      href={dashboardHref}
                      className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800"
                    >
                      <span>Manage Website</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Content Activity & Recent Articles */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3 lg:col-span-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-gray-500" />
              <h2 className="text-sm font-semibold text-gray-900">Recent Content Activity</h2>
            </div>
          </div>

          {loading && recentActivity.length === 0 ? (
            <p className="py-6 text-xs text-gray-500">Loading recent activity...</p>
          ) : recentActivity.length === 0 ? (
            <p className="py-6 text-xs text-gray-500">No content activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentActivity.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="block py-2.5 hover:bg-gray-50/70 -mx-2 px-2 rounded"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                      {item.label}
                    </span>
                    <span className="text-[11px] text-gray-400">
                      {item.websiteName}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs font-medium text-gray-900">
                    {item.detail}
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-400">
                    {formatDateTime(item.timestamp)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Recent Articles</h2>
            <Link
              href="/articles"
              className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline"
            >
              View all articles &rarr;
            </Link>
          </div>
          <ArticleTable
            articles={recentArticles}
            loading={loading}
            pageSize={6}
            onDelete={(article) => setDeleteTarget(article)}
            onTogglePublish={(article) => void handleTogglePublish(article)}
          />
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Article"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete Article"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
