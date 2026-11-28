"use client";

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  FileEdit,
  FileText,
  FolderTree,
  Image as ImageIcon,
  Plus,
  SearchCode,
  Settings,
} from "lucide-react";
import { useCms } from "@/lib/cms-store";
import {
  cn,
  findWebsiteBySlugParam,
  getWebsiteDashboardPath,
  getWebsiteInitials,
} from "@/lib/utils";
import { WebsiteStatusBadge } from "@/components/StatusBadge";
import { ArticlesPanel } from "@/components/panels/ArticlesPanel";
import { CategoriesTagsPanel } from "@/components/panels/CategoriesTagsPanel";
import { MediaLibraryPanel } from "@/components/panels/MediaLibraryPanel";
import { SeoManagementPanel } from "@/components/panels/SeoManagementPanel";
import { WebsiteSettingsPanel } from "@/components/panels/WebsiteSettingsPanel";
import { PublishingWorkflowPanel } from "@/components/panels/PublishingWorkflowPanel";

type WebsiteTab =
  | "articles"
  | "publishing"
  | "taxonomy"
  | "media"
  | "seo"
  | "settings";

const TABS: Array<{ id: WebsiteTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "articles", label: "Articles", icon: FileText },
  { id: "publishing", label: "Publishing", icon: CheckSquare },
  { id: "taxonomy", label: "Categories & Tags", icon: FolderTree },
  { id: "media", label: "Media Library", icon: ImageIcon },
  { id: "seo", label: "SEO Management", icon: SearchCode },
  { id: "settings", label: "Website Settings", icon: Settings },
];

function WebsiteWorkspaceContent() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { websites, articles, categories, tags, mediaAssets, loading } = useCms();

  const website = useMemo(
    () => (params?.slug ? findWebsiteBySlugParam(websites, params.slug) : undefined),
    [params?.slug, websites]
  );

  const rawTab = searchParams.get("tab") as WebsiteTab | null;
  const activeTab: WebsiteTab = TABS.some((t) => t.id === rawTab)
    ? (rawTab as WebsiteTab)
    : "articles";

  if (loading && !website) {
    return (
      <div className="mx-auto max-w-6xl rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
        Loading website workspace...
      </div>
    );
  }

  if (!website) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-gray-200 bg-white p-8 text-center space-y-4">
        <h1 className="text-lg font-semibold text-gray-900">Website Not Found</h1>
        <p className="text-sm text-gray-500">
          No managed website matches <code>{params?.slug}</code>.
        </p>
        <Link
          href="/"
          className="inline-flex items-center rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const basePath = getWebsiteDashboardPath(website);
  const siteArticles = articles.filter((a) => a.website_id === website.id);
  const publishedCount = siteArticles.filter((a) => a.status === "published").length;
  const draftCount = siteArticles.filter((a) => a.status === "draft").length;
  const pendingCount = siteArticles.filter((a) => a.status === "pending_review").length;
  const siteCategoriesCount = categories.filter((c) => c.website_id === website.id).length;
  const siteTagsCount = tags.filter((t) => t.website_id === website.id).length;
  const siteMediaCount = mediaAssets.filter((m) => m.website_id === website.id).length;

  const setTab = (tab: WebsiteTab) => {
    router.push(`${basePath}?tab=${tab}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Website Header */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3.5">
            <Link
              href="/"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              title="Back to Main Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100 text-sm font-bold text-gray-800">
              {website.logo_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={website.logo_url}
                  alt={`${website.name} logo`}
                  className="h-full w-full object-cover"
                />
              ) : (
                getWebsiteInitials(website.name)
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold tracking-tight text-gray-900">
                  {website.name}
                </h1>
                <WebsiteStatusBadge active={website.is_active} />
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <a
                  href={`https://${website.primary_domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-gray-900"
                >
                  <span>{website.primary_domain}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span>·</span>
                <span>Isolated Website Workspace</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Switch website workspace"
              value={website.id}
              onChange={(e) => {
                const target = websites.find((w) => w.id === e.target.value);
                if (target) router.push(getWebsiteDashboardPath(target));
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 focus:border-gray-900 focus:outline-none"
            >
              {websites.map((site) => (
                <option key={site.id} value={site.id}>
                  Switch: {site.name}
                </option>
              ))}
            </select>

            <Link
              href={`${basePath}/articles/new`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800"
            >
              <Plus className="h-4 w-4" />
              <span>New Article</span>
            </Link>
          </div>
        </div>

        {/* Website-Specific KPIs */}
        <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-medium text-gray-500">Total Articles</p>
            <p className="mt-0.5 text-lg font-semibold text-gray-900">{siteArticles.length}</p>
          </div>
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              Published
            </p>
            <p className="mt-0.5 text-lg font-semibold text-emerald-700">{publishedCount}</p>
          </div>
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
              <FileEdit className="h-3 w-3 text-gray-500" />
              Drafts
            </p>
            <p className="mt-0.5 text-lg font-semibold text-gray-900">{draftCount}</p>
          </div>
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-medium text-gray-500">Pending Approval</p>
            <p className="mt-0.5 text-lg font-semibold text-amber-700">{pendingCount}</p>
          </div>
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-medium text-gray-500">Categories / Tags</p>
            <p className="mt-0.5 text-lg font-semibold text-gray-900">
              {siteCategoriesCount} / {siteTagsCount}
            </p>
          </div>
          <div className="rounded-md bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-medium text-gray-500">Media Assets</p>
            <p className="mt-0.5 text-lg font-semibold text-gray-900">{siteMediaCount}</p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1 border-t border-gray-100 pt-3">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors",
                  isSelected
                    ? "bg-gray-900 text-white"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Workspace Section */}
      {activeTab === "articles" ? (
        <ArticlesPanel
          lockedWebsiteId={website.id}
          createHref={`${basePath}/articles/new`}
          editBasePath={`${basePath}/articles`}
        />
      ) : null}

      {activeTab === "publishing" ? (
        <PublishingWorkflowPanel lockedWebsiteId={website.id} />
      ) : null}

      {activeTab === "taxonomy" ? (
        <CategoriesTagsPanel lockedWebsiteId={website.id} />
      ) : null}

      {activeTab === "media" ? (
        <MediaLibraryPanel lockedWebsiteId={website.id} />
      ) : null}

      {activeTab === "seo" ? (
        <SeoManagementPanel lockedWebsiteId={website.id} />
      ) : null}

      {activeTab === "settings" ? (
        <WebsiteSettingsPanel websiteId={website.id} />
      ) : null}
    </div>
  );
}

export default function WebsiteAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
          Loading website workspace...
        </div>
      }
    >
      <WebsiteWorkspaceContent />
    </Suspense>
  );
}
